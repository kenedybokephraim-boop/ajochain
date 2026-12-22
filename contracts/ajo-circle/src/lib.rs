#![no_std]

mod types;

#[cfg(test)]
mod test;

use soroban_sdk::{contract, contractimpl, token, Address, Env, String, Symbol, Vec};
pub use types::{AjoError, Circle, CircleStatus, DataKey, MemberState, Vouch};

#[contract]
pub struct AjoCircleContract;

#[contractimpl]
impl AjoCircleContract {
    /// Create a new Ajo rotating savings circle and enroll the creator as member #1.
    /// Creator immediately locks `collateral_amount` in the contract.
    #[allow(clippy::too_many_arguments)]
    pub fn create_circle(
        env: Env,
        creator: Address,
        name: String,
        token: Address,
        contribution_amount: i128,
        collateral_amount: i128,
        max_members: u32,
        round_duration_secs: u64,
    ) -> Result<u64, AjoError> {
        creator.require_auth();

        if contribution_amount <= 0
            || collateral_amount < contribution_amount
            || max_members < 2
            || max_members > 50
            || round_duration_secs == 0
        {
            return Err(AjoError::InvalidConfig);
        }

        // Lock creator collateral in contract
        let contract_addr = env.current_contract_address();
        let token_client = token::Client::new(&env, &token);
        token_client.transfer(&creator, &contract_addr, &collateral_amount);

        let count: u64 = env
            .storage()
            .instance()
            .get(&DataKey::CircleCount)
            .unwrap_or(0);
        let circle_id = count.checked_add(1).ok_or(AjoError::ArithmeticOverflow)?;

        let mut members = Vec::new(&env);
        members.push_back(creator.clone());

        let circle = Circle {
            id: circle_id,
            name,
            creator: creator.clone(),
            token,
            contribution_amount,
            collateral_amount,
            max_members,
            round_duration_secs,
            current_round: 0,
            round_deadline: 0,
            status: CircleStatus::Open,
            members,
            total_distributed: 0,
        };

        let member_state = MemberState {
            address: creator.clone(),
            collateral_locked: collateral_amount,
            total_contributed: 0,
            missed_rounds: 0,
            has_received_payout: false,
        };

        env.storage()
            .instance()
            .set(&DataKey::CircleCount, &circle_id);
        env.storage()
            .persistent()
            .set(&DataKey::Circle(circle_id), &circle);
        env.storage()
            .persistent()
            .set(&DataKey::Member(circle_id, creator.clone()), &member_state);

        env.events().publish(
            (Symbol::new(&env, "ajo_created"), circle_id),
            (creator, contribution_amount, collateral_amount, max_members),
        );

        Ok(circle_id)
    }

    /// Guarantor stakes partial (or full) collateral on behalf of a prospective member (`vouchee`)
    /// while the circle is still `Open`. When `vouchee` calls `join_circle`, they only need to
    /// lock the remaining collateral (`circle.collateral_amount - vouch.amount_locked`).
    pub fn vouch_for_member(
        env: Env,
        circle_id: u64,
        guarantor: Address,
        vouchee: Address,
        amount: i128,
    ) -> Result<Vouch, AjoError> {
        guarantor.require_auth();

        let circle = Self::load_circle(&env, circle_id)?;
        if circle.status != CircleStatus::Open {
            return Err(AjoError::CircleNotOpen);
        }
        if guarantor == vouchee || amount <= 0 || amount > circle.collateral_amount {
            return Err(AjoError::InvalidVouch);
        }
        if env
            .storage()
            .persistent()
            .has(&DataKey::Member(circle_id, vouchee.clone()))
        {
            return Err(AjoError::AlreadyMember);
        }
        if env
            .storage()
            .persistent()
            .has(&DataKey::Vouch(circle_id, vouchee.clone()))
        {
            return Err(AjoError::AlreadyVouched);
        }

        // Transfer guarantor's staked backing into contract escrow
        let contract_addr = env.current_contract_address();
        let token_client = token::Client::new(&env, &circle.token);
        token_client.transfer(&guarantor, &contract_addr, &amount);

        let vouch = Vouch {
            guarantor: guarantor.clone(),
            vouchee: vouchee.clone(),
            amount_locked: amount,
            amount_slashed: 0,
        };

        env.storage()
            .persistent()
            .set(&DataKey::Vouch(circle_id, vouchee.clone()), &vouch);

        env.events().publish(
            (Symbol::new(&env, "ajo_vouched"), circle_id),
            (guarantor, vouchee, amount),
        );

        Ok(vouch)
    }

    /// Join an open circle by locking the required collateral (reduced by any active guarantor vouch).
    /// Automatically activates round 1 once `max_members` have enrolled.
    pub fn join_circle(env: Env, circle_id: u64, member: Address) -> Result<Circle, AjoError> {
        member.require_auth();

        let mut circle = Self::load_circle(&env, circle_id)?;
        if circle.status != CircleStatus::Open {
            return Err(AjoError::CircleNotOpen);
        }
        if circle.members.len() >= circle.max_members {
            return Err(AjoError::CircleFull);
        }
        if env
            .storage()
            .persistent()
            .has(&DataKey::Member(circle_id, member.clone()))
        {
            return Err(AjoError::AlreadyMember);
        }

        // Check if a guarantor already staked partial collateral for this member
        let vouched_amount: i128 = env
            .storage()
            .persistent()
            .get::<DataKey, Vouch>(&DataKey::Vouch(circle_id, member.clone()))
            .map(|v| v.amount_locked)
            .unwrap_or(0);

        let member_required_collateral = circle
            .collateral_amount
            .checked_sub(vouched_amount)
            .ok_or(AjoError::ArithmeticOverflow)?;

        if member_required_collateral > 0 {
            let contract_addr = env.current_contract_address();
            let token_client = token::Client::new(&env, &circle.token);
            token_client.transfer(&member, &contract_addr, &member_required_collateral);
        }

        circle.members.push_back(member.clone());

        let member_state = MemberState {
            address: member.clone(),
            collateral_locked: member_required_collateral,
            total_contributed: 0,
            missed_rounds: 0,
            has_received_payout: false,
        };

        env.storage()
            .persistent()
            .set(&DataKey::Member(circle_id, member.clone()), &member_state);

        // Start round 1 automatically when full
        if circle.members.len() == circle.max_members {
            circle.status = CircleStatus::Active;
            circle.current_round = 1;
            circle.round_deadline = env
                .ledger()
                .timestamp()
                .checked_add(circle.round_duration_secs)
                .ok_or(AjoError::ArithmeticOverflow)?;
        }

        env.storage()
            .persistent()
            .set(&DataKey::Circle(circle_id), &circle);

        env.events().publish(
            (Symbol::new(&env, "ajo_joined"), circle_id),
            (member, circle.members.len(), circle.status.clone()),
        );

        Ok(circle)
    }

    /// Deposit the current round's contribution.
    /// If this is the final contribution needed for the round, immediately pays out the round's
    /// beneficiary and rotates to the next round (or completes the circle and refunds collateral).
    pub fn contribute(env: Env, circle_id: u64, member: Address) -> Result<Circle, AjoError> {
        member.require_auth();

        let mut circle = Self::load_circle(&env, circle_id)?;
        if circle.status != CircleStatus::Active {
            return Err(AjoError::CircleNotActive);
        }

        let mut member_state: MemberState = env
            .storage()
            .persistent()
            .get(&DataKey::Member(circle_id, member.clone()))
            .ok_or(AjoError::NotMember)?;

        let round = circle.current_round;
        let paid_key = DataKey::RoundPaid(circle_id, round, member.clone());
        if env.storage().persistent().get(&paid_key).unwrap_or(false) {
            return Err(AjoError::AlreadyPaidRound);
        }

        // Transfer contribution to contract
        let contract_addr = env.current_contract_address();
        let token_client = token::Client::new(&env, &circle.token);
        token_client.transfer(&member, &contract_addr, &circle.contribution_amount);

        member_state.total_contributed = member_state
            .total_contributed
            .checked_add(circle.contribution_amount)
            .ok_or(AjoError::ArithmeticOverflow)?;

        env.storage()
            .persistent()
            .set(&DataKey::Member(circle_id, member.clone()), &member_state);
        env.storage().persistent().set(&paid_key, &true);

        let count_key = DataKey::RoundPaidCount(circle_id, round);
        let paid_count: u32 = env
            .storage()
            .persistent()
            .get(&count_key)
            .unwrap_or(0_u32)
            .checked_add(1)
            .ok_or(AjoError::ArithmeticOverflow)?;
        env.storage().persistent().set(&count_key, &paid_count);

        env.events().publish(
            (Symbol::new(&env, "ajo_contributed"), circle_id),
            (member, round, circle.contribution_amount),
        );

        // Auto-settle round if everyone paid
        if paid_count == circle.max_members {
            let pot = circle
                .contribution_amount
                .checked_mul(circle.max_members as i128)
                .ok_or(AjoError::ArithmeticOverflow)?;
            Self::settle_round(&env, &mut circle, pot)?;
        }

        env.storage()
            .persistent()
            .set(&DataKey::Circle(circle_id), &circle);

        Ok(circle)
    }

    /// Permissionless settlement crank callable after `round_deadline` passes.
    /// Slashes collateral from any member who missed the current round to make the pot whole.
    /// If the defaulter was backed by a guarantor, the slash is split 50/50 between the member's
    /// collateral and the guarantor's vouched stake (spilling over if either runs out).
    pub fn slash_and_advance(env: Env, circle_id: u64) -> Result<Circle, AjoError> {
        let mut circle = Self::load_circle(&env, circle_id)?;
        if circle.status != CircleStatus::Active {
            return Err(AjoError::CircleNotActive);
        }
        if env.ledger().timestamp() <= circle.round_deadline {
            return Err(AjoError::DeadlineNotReached);
        }

        let round = circle.current_round;
        let mut pot: i128 = 0;

        for member_addr in circle.members.iter() {
            let paid_key = DataKey::RoundPaid(circle_id, round, member_addr.clone());
            let has_paid: bool = env.storage().persistent().get(&paid_key).unwrap_or(false);

            if has_paid {
                pot = pot
                    .checked_add(circle.contribution_amount)
                    .ok_or(AjoError::ArithmeticOverflow)?;
            } else {
                let mut m_state: MemberState = env
                    .storage()
                    .persistent()
                    .get(&DataKey::Member(circle_id, member_addr.clone()))
                    .ok_or(AjoError::NotMember)?;

                let needed = circle.contribution_amount;
                let vouch_key = DataKey::Vouch(circle_id, member_addr.clone());
                let maybe_vouch: Option<Vouch> = env.storage().persistent().get(&vouch_key);

                let (member_slash, guarantor_slash) = if let Some(mut vouch) = maybe_vouch {
                    if vouch.amount_locked > 0 {
                        let guarantor_target = needed / 2;
                        let member_target = needed - guarantor_target;

                        let mut m_take = m_state.collateral_locked.min(member_target);
                        let mut g_take = vouch.amount_locked.min(guarantor_target);

                        // Spill any shortfall to whichever side still has locked funds
                        let mut shortfall = needed - (m_take + g_take);
                        if shortfall > 0 {
                            let m_extra = (m_state.collateral_locked - m_take).min(shortfall);
                            m_take += m_extra;
                            shortfall -= m_extra;
                        }
                        if shortfall > 0 {
                            let g_extra = (vouch.amount_locked - g_take).min(shortfall);
                            g_take += g_extra;
                        }

                        vouch.amount_locked -= g_take;
                        vouch.amount_slashed = vouch
                            .amount_slashed
                            .checked_add(g_take)
                            .ok_or(AjoError::ArithmeticOverflow)?;
                        env.storage().persistent().set(&vouch_key, &vouch);

                        if g_take > 0 {
                            env.events().publish(
                                (Symbol::new(&env, "ajo_guarantor_slashed"), circle_id),
                                (vouch.guarantor, member_addr.clone(), round, g_take),
                            );
                        }

                        (m_take, g_take)
                    } else {
                        (m_state.collateral_locked.min(needed), 0)
                    }
                } else {
                    (m_state.collateral_locked.min(needed), 0)
                };

                m_state.collateral_locked -= member_slash;
                m_state.missed_rounds += 1;

                let total_slashed = member_slash
                    .checked_add(guarantor_slash)
                    .ok_or(AjoError::ArithmeticOverflow)?;
                pot = pot
                    .checked_add(total_slashed)
                    .ok_or(AjoError::ArithmeticOverflow)?;

                env.storage().persistent().set(
                    &DataKey::Member(circle_id, member_addr.clone()),
                    &m_state,
                );

                env.events().publish(
                    (Symbol::new(&env, "ajo_slashed"), circle_id),
                    (member_addr, round, member_slash, guarantor_slash),
                );
            }
        }

        Self::settle_round(&env, &mut circle, pot)?;

        env.storage()
            .persistent()
            .set(&DataKey::Circle(circle_id), &circle);

        Ok(circle)
    }

    // --- Read-only queries ---

    pub fn get_circle(env: Env, circle_id: u64) -> Result<Circle, AjoError> {
        Self::load_circle(&env, circle_id)
    }

    pub fn get_member(env: Env, circle_id: u64, member: Address) -> Result<MemberState, AjoError> {
        env.storage()
            .persistent()
            .get(&DataKey::Member(circle_id, member))
            .ok_or(AjoError::NotMember)
    }

    pub fn get_vouch(env: Env, circle_id: u64, vouchee: Address) -> Option<Vouch> {
        env.storage()
            .persistent()
            .get(&DataKey::Vouch(circle_id, vouchee))
    }

    pub fn has_paid_round(env: Env, circle_id: u64, round: u32, member: Address) -> bool {
        env.storage()
            .persistent()
            .get(&DataKey::RoundPaid(circle_id, round, member))
            .unwrap_or(false)
    }

    pub fn get_circle_count(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&DataKey::CircleCount)
            .unwrap_or(0)
    }

    // --- Internal helpers ---

    fn load_circle(env: &Env, circle_id: u64) -> Result<Circle, AjoError> {
        env.storage()
            .persistent()
            .get(&DataKey::Circle(circle_id))
            .ok_or(AjoError::CircleNotFound)
    }

    fn settle_round(env: &Env, circle: &mut Circle, pot: i128) -> Result<(), AjoError> {
        let round = circle.current_round;
        let recipient_idx = round - 1;
        let recipient = circle
            .members
            .get(recipient_idx)
            .ok_or(AjoError::NotMember)?;

        let contract_addr = env.current_contract_address();
        let token_client = token::Client::new(env, &circle.token);

        if pot > 0 {
            token_client.transfer(&contract_addr, &recipient, &pot);
        }

        let mut recipient_state: MemberState = env
            .storage()
            .persistent()
            .get(&DataKey::Member(circle.id, recipient.clone()))
            .ok_or(AjoError::NotMember)?;
        recipient_state.has_received_payout = true;
        env.storage().persistent().set(
            &DataKey::Member(circle.id, recipient.clone()),
            &recipient_state,
        );

        circle.total_distributed = circle
            .total_distributed
            .checked_add(pot)
            .ok_or(AjoError::ArithmeticOverflow)?;

        env.events().publish(
            (Symbol::new(env, "ajo_payout"), circle.id),
            (recipient, round, pot),
        );

        if round >= circle.max_members {
            // Final round done: mark completed and refund remaining collateral to members & guarantors
            circle.status = CircleStatus::Completed;
            circle.round_deadline = 0;

            for member_addr in circle.members.iter() {
                let mut m_state: MemberState = env
                    .storage()
                    .persistent()
                    .get(&DataKey::Member(circle.id, member_addr.clone()))
                    .ok_or(AjoError::NotMember)?;

                if m_state.collateral_locked > 0 {
                    let refund = m_state.collateral_locked;
                    m_state.collateral_locked = 0;
                    token_client.transfer(&contract_addr, &member_addr, &refund);
                    env.storage().persistent().set(
                        &DataKey::Member(circle.id, member_addr.clone()),
                        &m_state,
                    );
                }

                // Refund any remaining guarantor vouch back to the guarantor
                let vouch_key = DataKey::Vouch(circle.id, member_addr.clone());
                if let Some(mut vouch) = env.storage().persistent().get::<DataKey, Vouch>(&vouch_key)
                {
                    if vouch.amount_locked > 0 {
                        let g_refund = vouch.amount_locked;
                        vouch.amount_locked = 0;
                        token_client.transfer(&contract_addr, &vouch.guarantor, &g_refund);
                        env.storage().persistent().set(&vouch_key, &vouch);
                    }
                }
            }

            env.events().publish(
                (Symbol::new(env, "ajo_completed"), circle.id),
                circle.total_distributed,
            );
        } else {
            circle.current_round = round + 1;
            circle.round_deadline = env
                .ledger()
                .timestamp()
                .checked_add(circle.round_duration_secs)
                .ok_or(AjoError::ArithmeticOverflow)?;
        }

        Ok(())
    }
}
