#![cfg(test)]

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token, Address, Env, String,
};

fn setup_token<'a>(
    env: &'a Env,
    admin: &Address,
) -> (Address, token::Client<'a>, token::StellarAssetClient<'a>) {
    let sac = env.register_stellar_asset_contract_v2(admin.clone());
    let addr = sac.address();
    let client = token::Client::new(env, &addr);
    let admin_client = token::StellarAssetClient::new(env, &addr);
    (addr, client, admin_client)
}

#[test]
fn test_full_three_member_ajo_rotation_and_collateral_refund() {
    let env = Env::default();
    env.mock_all_auths();

    let admin = Address::generate(&env);
    let alice = Address::generate(&env);
    let bob = Address::generate(&env);
    let chioma = Address::generate(&env);

    let (token_id, token_client, token_admin) = setup_token(&env, &admin);
    for user in [&alice, &bob, &chioma] {
        token_admin.mint(user, &1_000_0000000); // 1,000 USDC (7 decimals)
    }

    let contract_id = env.register(AjoCircleContract, ());
    let client = AjoCircleContractClient::new(&env, &contract_id);

    let contribution = 100_0000000_i128; // 100 USDC
    let collateral = 200_0000000_i128; // 200 USDC
    let round_duration = 7 * 24 * 3600; // 7 days

    let circle_id = client.create_circle(
        &alice,
        &String::from_str(&env, "Lagos Devs Ajo"),
        &token_id,
        &contribution,
        &collateral,
        &3,
        &round_duration,
    );
    assert_eq!(circle_id, 1);

    let c = client.join_circle(&circle_id, &bob);
    assert_eq!(c.status, CircleStatus::Open);

    let c = client.join_circle(&circle_id, &chioma);
    assert_eq!(c.status, CircleStatus::Active);
    assert_eq!(c.current_round, 1);

    // Round 1: all 3 pay -> Alice receives 300 USDC
    client.contribute(&circle_id, &alice);
    client.contribute(&circle_id, &bob);
    let c = client.contribute(&circle_id, &chioma);
    assert_eq!(c.current_round, 2);
    assert_eq!(
        token_client.balance(&alice),
        1_000_0000000 - collateral - contribution + 3 * contribution
    );

    // Round 2: all 3 pay -> Bob receives 300 USDC
    client.contribute(&circle_id, &alice);
    client.contribute(&circle_id, &bob);
    let c = client.contribute(&circle_id, &chioma);
    assert_eq!(c.current_round, 3);

    // Round 3 (final): all 3 pay -> Chioma receives 300 USDC + everyone gets 200 USDC collateral refunded
    client.contribute(&circle_id, &alice);
    client.contribute(&circle_id, &bob);
    let c = client.contribute(&circle_id, &chioma);
    assert_eq!(c.status, CircleStatus::Completed);
    assert_eq!(c.total_distributed, 900_0000000);

    // Net balance for every honest member returns to 1,000 USDC
    assert_eq!(token_client.balance(&alice), 1_000_0000000);
    assert_eq!(token_client.balance(&bob), 1_000_0000000);
    assert_eq!(token_client.balance(&chioma), 1_000_0000000);
    assert_eq!(token_client.balance(&contract_id), 0);
}

#[test]
fn test_slash_defaulter_after_deadline() {
    let env = Env::default();
    env.mock_all_auths();

    let admin = Address::generate(&env);
    let alice = Address::generate(&env);
    let bob = Address::generate(&env);

    let (token_id, token_client, token_admin) = setup_token(&env, &admin);
    token_admin.mint(&alice, &500_0000000);
    token_admin.mint(&bob, &500_0000000);

    let contract_id = env.register(AjoCircleContract, ());
    let client = AjoCircleContractClient::new(&env, &contract_id);

    let contribution = 100_0000000_i128;
    let collateral = 150_0000000_i128;
    let duration = 86_400; // 1 day

    let circle_id = client.create_circle(
        &alice,
        &String::from_str(&env, "2-Person Sprint"),
        &token_id,
        &contribution,
        &collateral,
        &2,
        &duration,
    );
    client.join_circle(&circle_id, &bob);

    // Round 1: Alice pays, Bob ghosts
    client.contribute(&circle_id, &alice);

    // Fast-forward past deadline
    env.ledger().with_mut(|li| {
        li.timestamp += duration + 10;
    });

    let c = client.slash_and_advance(&circle_id);
    assert_eq!(c.current_round, 2);

    // Alice still received the full 200 USDC pot (her 100 + Bob's 100 slashed collateral)
    assert_eq!(
        token_client.balance(&alice),
        500_0000000 - collateral - contribution + 2 * contribution
    );

    let bob_state = client.get_member(&circle_id, &bob);
    assert_eq!(bob_state.missed_rounds, 1);
    assert_eq!(bob_state.collateral_locked, collateral - contribution);
}

#[test]
fn test_double_contribution_rejected() {
    let env = Env::default();
    env.mock_all_auths();

    let admin = Address::generate(&env);
    let alice = Address::generate(&env);
    let bob = Address::generate(&env);

    let (token_id, _, token_admin) = setup_token(&env, &admin);
    token_admin.mint(&alice, &1_000_0000000);
    token_admin.mint(&bob, &1_000_0000000);

    let contract_id = env.register(AjoCircleContract, ());
    let client = AjoCircleContractClient::new(&env, &contract_id);

    let circle_id = client.create_circle(
        &alice,
        &String::from_str(&env, "Double Pay Check"),
        &token_id,
        &100_0000000,
        &200_0000000,
        &2,
        &86_400,
    );
    client.join_circle(&circle_id, &bob);

    // First contribution succeeds
    client.contribute(&circle_id, &alice);

    // Second contribution in the same round must fail with AlreadyPaidRound
    let res = client.try_contribute(&circle_id, &alice);
    assert_eq!(res, Err(Ok(AjoError::AlreadyPaidRound)));
}

#[test]
fn test_non_member_deposit_rejected() {
    let env = Env::default();
    env.mock_all_auths();

    let admin = Address::generate(&env);
    let alice = Address::generate(&env);
    let bob = Address::generate(&env);
    let outsider = Address::generate(&env);

    let (token_id, _, token_admin) = setup_token(&env, &admin);
    token_admin.mint(&alice, &1_000_0000000);
    token_admin.mint(&bob, &1_000_0000000);
    token_admin.mint(&outsider, &1_000_0000000);

    let contract_id = env.register(AjoCircleContract, ());
    let client = AjoCircleContractClient::new(&env, &contract_id);

    let circle_id = client.create_circle(
        &alice,
        &String::from_str(&env, "Members Only"),
        &token_id,
        &100_0000000,
        &200_0000000,
        &2,
        &86_400,
    );
    client.join_circle(&circle_id, &bob);

    let res = client.try_contribute(&circle_id, &outsider);
    assert_eq!(res, Err(Ok(AjoError::NotMember)));
}

#[test]
fn test_early_slash_before_deadline_rejected() {
    let env = Env::default();
    env.mock_all_auths();

    let admin = Address::generate(&env);
    let alice = Address::generate(&env);
    let bob = Address::generate(&env);

    let (token_id, _, token_admin) = setup_token(&env, &admin);
    token_admin.mint(&alice, &1_000_0000000);
    token_admin.mint(&bob, &1_000_0000000);

    let contract_id = env.register(AjoCircleContract, ());
    let client = AjoCircleContractClient::new(&env, &contract_id);

    let duration = 86_400_u64;
    let circle_id = client.create_circle(
        &alice,
        &String::from_str(&env, "No Early Slash"),
        &token_id,
        &100_0000000,
        &200_0000000,
        &2,
        &duration,
    );
    client.join_circle(&circle_id, &bob);
    client.contribute(&circle_id, &alice);

    // Advance halfway to deadline (still before round_deadline)
    env.ledger().with_mut(|li| {
        li.timestamp += duration / 2;
    });

    let res = client.try_slash_and_advance(&circle_id);
    assert_eq!(res, Err(Ok(AjoError::DeadlineNotReached)));
}

#[test]
fn test_guarantor_vouching_happy_path_and_full_refund() {
    let env = Env::default();
    env.mock_all_auths();

    let admin = Address::generate(&env);
    let alice = Address::generate(&env);
    let bob = Address::generate(&env); // newcomer with partial collateral
    let guarantor = Address::generate(&env);

    let (token_id, token_client, token_admin) = setup_token(&env, &admin);
    token_admin.mint(&alice, &1_000_0000000);
    token_admin.mint(&bob, &500_0000000);
    token_admin.mint(&guarantor, &500_0000000);

    let contract_id = env.register(AjoCircleContract, ());
    let client = AjoCircleContractClient::new(&env, &contract_id);

    let contribution = 100_0000000_i128; // 100 USDC
    let collateral = 200_0000000_i128; // 200 USDC
    let vouch_amt = 100_0000000_i128; // guarantor covers half (100 USDC)

    let circle_id = client.create_circle(
        &alice,
        &String::from_str(&env, "Vouched Ajo"),
        &token_id,
        &contribution,
        &collateral,
        &2,
        &86_400,
    );

    // Guarantor vouches 100 USDC for Bob
    let vouch = client.vouch_for_member(&circle_id, &guarantor, &bob, &vouch_amt);
    assert_eq!(vouch.amount_locked, vouch_amt);
    assert_eq!(token_client.balance(&guarantor), 400_0000000);

    // Bob only has to lock the remaining 100 USDC collateral when joining
    let c = client.join_circle(&circle_id, &bob);
    assert_eq!(c.status, CircleStatus::Active);
    assert_eq!(token_client.balance(&bob), 400_0000000);
    assert_eq!(
        client.get_member(&circle_id, &bob).collateral_locked,
        collateral - vouch_amt
    );

    // Both rounds complete cleanly
    client.contribute(&circle_id, &alice);
    client.contribute(&circle_id, &bob);
    client.contribute(&circle_id, &alice);
    let c = client.contribute(&circle_id, &bob);
    assert_eq!(c.status, CircleStatus::Completed);

    // Everyone — including the guarantor — receives their full stake back
    assert_eq!(token_client.balance(&alice), 1_000_0000000);
    assert_eq!(token_client.balance(&bob), 500_0000000);
    assert_eq!(token_client.balance(&guarantor), 500_0000000);
    assert_eq!(token_client.balance(&contract_id), 0);

    let final_vouch = client.get_vouch(&circle_id, &bob).unwrap();
    assert_eq!(final_vouch.amount_locked, 0);
    assert_eq!(final_vouch.amount_slashed, 0);
}

#[test]
fn test_guarantor_vouching_default_split_and_remainder_refund() {
    let env = Env::default();
    env.mock_all_auths();

    let admin = Address::generate(&env);
    let alice = Address::generate(&env);
    let bob = Address::generate(&env);
    let guarantor = Address::generate(&env);

    let (token_id, token_client, token_admin) = setup_token(&env, &admin);
    token_admin.mint(&alice, &1_000_0000000);
    token_admin.mint(&bob, &500_0000000);
    token_admin.mint(&guarantor, &500_0000000);

    let contract_id = env.register(AjoCircleContract, ());
    let client = AjoCircleContractClient::new(&env, &contract_id);

    let contribution = 100_0000000_i128; // 100 USDC
    let collateral = 200_0000000_i128; // 200 USDC
    let vouch_amt = 100_0000000_i128; // 100 USDC from guarantor, 100 USDC from Bob
    let duration = 86_400_u64;

    let circle_id = client.create_circle(
        &alice,
        &String::from_str(&env, "Shared Risk Ajo"),
        &token_id,
        &contribution,
        &collateral,
        &2,
        &duration,
    );

    client.vouch_for_member(&circle_id, &guarantor, &bob, &vouch_amt);
    client.join_circle(&circle_id, &bob);

    // Round 1: Alice pays, Bob misses deadline
    client.contribute(&circle_id, &alice);
    env.ledger().with_mut(|li| {
        li.timestamp += duration + 1;
    });

    let c = client.slash_and_advance(&circle_id);
    assert_eq!(c.current_round, 2);

    // 100 USDC missed contribution is split 50/50: 50 USDC from Bob, 50 USDC from Guarantor
    let bob_state = client.get_member(&circle_id, &bob);
    assert_eq!(bob_state.missed_rounds, 1);
    assert_eq!(bob_state.collateral_locked, 50_0000000);

    let vouch_after_slash = client.get_vouch(&circle_id, &bob).unwrap();
    assert_eq!(vouch_after_slash.amount_locked, 50_0000000);
    assert_eq!(vouch_after_slash.amount_slashed, 50_0000000);

    // Alice still got the full 200 USDC Round 1 pot
    assert_eq!(
        token_client.balance(&alice),
        1_000_0000000 - collateral - contribution + 2 * contribution
    );

    // Round 2: Both Alice and Bob pay honestly -> Circle completes
    client.contribute(&circle_id, &alice);
    let c = client.contribute(&circle_id, &bob);
    assert_eq!(c.status, CircleStatus::Completed);

    // Final settlement checks:
    // - Alice: started 1000, paid 200 across 2 rounds, received 200 in round 1, collateral refunded -> 1000
    assert_eq!(token_client.balance(&alice), 1_000_0000000);
    // - Guarantor: started 500, vouched 100, lost 50 to slash, refunded remaining 50 -> 450
    assert_eq!(token_client.balance(&guarantor), 450_0000000);
    // - Bob: started 500, locked 100, lost 50 to slash (50 refunded), paid 100 in R2, received 200 pot in R2 -> 550
    assert_eq!(token_client.balance(&bob), 550_0000000);
    // - Contract holds 0 stroops at completion
    assert_eq!(token_client.balance(&contract_id), 0);
}

#[test]
fn test_invalid_vouch_rules() {
    let env = Env::default();
    env.mock_all_auths();

    let admin = Address::generate(&env);
    let alice = Address::generate(&env);
    let bob = Address::generate(&env);
    let guarantor = Address::generate(&env);

    let (token_id, _, token_admin) = setup_token(&env, &admin);
    token_admin.mint(&alice, &1_000_0000000);
    token_admin.mint(&bob, &1_000_0000000);
    token_admin.mint(&guarantor, &1_000_0000000);

    let contract_id = env.register(AjoCircleContract, ());
    let client = AjoCircleContractClient::new(&env, &contract_id);

    let circle_id = client.create_circle(
        &alice,
        &String::from_str(&env, "Vouch Validation"),
        &token_id,
        &100_0000000,
        &200_0000000,
        &2,
        &86_400,
    );

    // Self-vouch rejected
    assert_eq!(
        client.try_vouch_for_member(&circle_id, &bob, &bob, &50_0000000),
        Err(Ok(AjoError::InvalidVouch))
    );

    // Zero or excessive amount rejected
    assert_eq!(
        client.try_vouch_for_member(&circle_id, &guarantor, &bob, &0),
        Err(Ok(AjoError::InvalidVouch))
    );
    assert_eq!(
        client.try_vouch_for_member(&circle_id, &guarantor, &bob, &250_0000000),
        Err(Ok(AjoError::InvalidVouch))
    );

    // Valid vouch succeeds, duplicate vouch rejected
    client.vouch_for_member(&circle_id, &guarantor, &bob, &100_0000000);
    assert_eq!(
        client.try_vouch_for_member(&circle_id, &alice, &bob, &50_0000000),
        Err(Ok(AjoError::AlreadyVouched))
    );
}
