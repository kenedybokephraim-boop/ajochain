use soroban_sdk::{contracterror, contracttype, Address, String, Vec};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum AjoError {
    CircleNotFound = 1,
    CircleNotOpen = 2,
    CircleNotActive = 3,
    CircleFull = 4,
    AlreadyMember = 5,
    NotMember = 6,
    AlreadyPaidRound = 7,
    InvalidConfig = 8,
    DeadlineNotReached = 9,
    ArithmeticOverflow = 10,
    InvalidVouch = 11,
    AlreadyVouched = 12,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum CircleStatus {
    Open = 0,
    Active = 1,
    Completed = 2,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Circle {
    pub id: u64,
    pub name: String,
    pub creator: Address,
    pub token: Address,
    pub contribution_amount: i128,
    pub collateral_amount: i128,
    pub max_members: u32,
    pub round_duration_secs: u64,
    pub current_round: u32,
    pub round_deadline: u64,
    pub status: CircleStatus,
    pub members: Vec<Address>,
    pub total_distributed: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MemberState {
    pub address: Address,
    pub collateral_locked: i128,
    pub total_contributed: i128,
    pub missed_rounds: u32,
    pub has_received_payout: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Vouch {
    pub guarantor: Address,
    pub vouchee: Address,
    pub amount_locked: i128,
    pub amount_slashed: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DataKey {
    CircleCount,
    Circle(u64),
    Member(u64, Address),
    Vouch(u64, Address),
    RoundPaid(u64, u32, Address),
    RoundPaidCount(u64, u32),
}
