export type StellarNetwork = "testnet" | "mainnet";

export type CircleStatus = "Open" | "Active" | "Completed";

export interface Circle {
  id: bigint;
  name: string;
  creator: string;
  token: string;
  contributionAmount: bigint;
  collateralAmount: bigint;
  maxMembers: number;
  roundDurationSecs: bigint;
  currentRound: number;
  roundDeadline: bigint;
  status: CircleStatus;
  members: string[];
  totalDistributed: bigint;
}

export interface MemberState {
  address: string;
  collateralLocked: bigint;
  totalContributed: bigint;
  missedRounds: number;
  hasReceivedPayout: boolean;
}

export interface CreateCircleParams {
  creator: string;
  name: string;
  token: string;
  contributionAmount: bigint;
  collateralAmount: bigint;
  maxMembers: number;
  roundDurationSecs: bigint;
}

export interface AjoChainClientConfig {
  contractId: string;
  network?: StellarNetwork;
  rpcUrl?: string;
  networkPassphrase?: string;
}

export interface ReceiptLink {
  txHash: string;
  explorerUrl: string;
  network: StellarNetwork;
}
