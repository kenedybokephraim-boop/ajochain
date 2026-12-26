import {
  Address,
  Contract,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { rpc as SorobanRpc } from "@stellar/stellar-sdk";
import type {
  AjoChainClientConfig,
  Circle,
  CircleStatus,
  CreateCircleParams,
  MemberState,
  ReceiptLink,
  StellarNetwork,
} from "./types";
import { getStellarExpertTxUrl } from "./receipts";

const DEFAULT_RPC: Record<StellarNetwork, string> = {
  testnet: "https://soroban-testnet.stellar.org",
  mainnet: "https://soroban-rpc.mainnet.stellar.gateway.fm",
};

const DEFAULT_PASSPHRASE: Record<StellarNetwork, string> = {
  testnet: Networks.TESTNET,
  mainnet: Networks.PUBLIC,
};

const READ_SOURCE_ACCOUNT =
  "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

export class AjoChainClient {
  public readonly contractId: string;
  public readonly network: StellarNetwork;
  public readonly networkPassphrase: string;
  public readonly server: SorobanRpc.Server;
  private readonly contract: Contract;

  constructor(config: AjoChainClientConfig) {
    this.contractId = config.contractId;
    this.network = config.network ?? "testnet";
    this.networkPassphrase =
      config.networkPassphrase ?? DEFAULT_PASSPHRASE[this.network];
    this.server = new SorobanRpc.Server(
      config.rpcUrl ?? DEFAULT_RPC[this.network]
    );
    this.contract = new Contract(this.contractId);
  }

  // --- Transaction builders (sign with Passkey Kit or Freighter on the client) ---

  async buildCreateCircleTx(params: CreateCircleParams): Promise<string> {
    return this.buildCallXdr(params.creator, "create_circle", [
      new Address(params.creator).toScVal(),
      nativeToScVal(params.name, { type: "string" }),
      new Address(params.token).toScVal(),
      nativeToScVal(params.contributionAmount, { type: "i128" }),
      nativeToScVal(params.collateralAmount, { type: "i128" }),
      nativeToScVal(params.maxMembers, { type: "u32" }),
      nativeToScVal(params.roundDurationSecs, { type: "u64" }),
    ]);
  }

  async buildJoinCircleTx(circleId: bigint, member: string): Promise<string> {
    return this.buildCallXdr(member, "join_circle", [
      nativeToScVal(circleId, { type: "u64" }),
      new Address(member).toScVal(),
    ]);
  }

  async buildContributeTx(circleId: bigint, member: string): Promise<string> {
    return this.buildCallXdr(member, "contribute", [
      nativeToScVal(circleId, { type: "u64" }),
      new Address(member).toScVal(),
    ]);
  }

  async buildSlashAndAdvanceTx(
    circleId: bigint,
    caller: string
  ): Promise<string> {
    return this.buildCallXdr(caller, "slash_and_advance", [
      nativeToScVal(circleId, { type: "u64" }),
    ]);
  }

  /**
   * Submit a signed transaction XDR to Soroban RPC and poll until confirmed or failed.
   * Accepts either a raw base64 XDR string or a Freighter-style `{ signedTxXdr }` object.
   */
  async submitTransaction(
    signedXdr: string | { signedTxXdr: string },
    maxAttempts = 20
  ): Promise<ReceiptLink> {
    const xdrString =
      typeof signedXdr === "string" ? signedXdr : signedXdr?.signedTxXdr;
    if (typeof xdrString !== "string" || !xdrString.trim()) {
      throw new Error("Invalid signed XDR payload: expected a non-empty base64 string.");
    }

    const tx = TransactionBuilder.fromXDR(xdrString, this.networkPassphrase);
    const sendRes = await this.server.sendTransaction(tx);

    if (sendRes.status === "ERROR") {
      throw new Error(
        `Soroban rejected transaction ${sendRes.hash}: ${JSON.stringify(sendRes.errorResult ?? "unknown error")}`
      );
    }
    if (sendRes.status !== "PENDING" && sendRes.status !== "DUPLICATE") {
      throw new Error(`Unexpected Soroban submission status: ${sendRes.status}`);
    }

    for (let i = 0; i < maxAttempts; i++) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      const txRes = await this.server.getTransaction(sendRes.hash);
      if (txRes.status === SorobanRpc.Api.GetTransactionStatus.SUCCESS) {
        return {
          txHash: sendRes.hash,
          explorerUrl: getStellarExpertTxUrl(sendRes.hash, this.network),
          network: this.network,
        };
      }
      if (txRes.status === SorobanRpc.Api.GetTransactionStatus.FAILED) {
        throw new Error(`Transaction ${sendRes.hash} failed on-chain.`);
      }
    }

    throw new Error(
      `Timed out waiting for confirmation of ${sendRes.hash}. Check Stellar Expert.`
    );
  }

  // --- Read-only Soroban simulations ---

  async getCircle(circleId: bigint): Promise<Circle | null> {
    const raw = await this.simulateRead("get_circle", [
      nativeToScVal(circleId, { type: "u64" }),
    ]);
    if (!raw) return null;
    return this.mapCircle(raw);
  }

  async getMember(
    circleId: bigint,
    memberAddress: string
  ): Promise<MemberState | null> {
    const raw = await this.simulateRead("get_member", [
      nativeToScVal(circleId, { type: "u64" }),
      new Address(memberAddress).toScVal(),
    ]);
    if (!raw) return null;
    return {
      address: String(raw.address),
      collateralLocked: BigInt(raw.collateral_locked),
      totalContributed: BigInt(raw.total_contributed),
      missedRounds: Number(raw.missed_rounds),
      hasReceivedPayout: Boolean(raw.has_received_payout),
    };
  }

  async hasPaidRound(
    circleId: bigint,
    round: number,
    memberAddress: string
  ): Promise<boolean> {
    const raw = await this.simulateRead("has_paid_round", [
      nativeToScVal(circleId, { type: "u64" }),
      nativeToScVal(round, { type: "u32" }),
      new Address(memberAddress).toScVal(),
    ]);
    return Boolean(raw);
  }

  async getCircleCount(): Promise<bigint> {
    const raw = await this.simulateRead("get_circle_count", []);
    return raw ? BigInt(raw) : 0n;
  }

  // --- Internals ---

  private async buildCallXdr(
    sourcePublicKey: string,
    method: string,
    args: xdr.ScVal[]
  ): Promise<string> {
    const account = await this.server.getAccount(sourcePublicKey);
    const tx = new TransactionBuilder(account, {
      fee: "10000",
      networkPassphrase: this.networkPassphrase,
    })
      .addOperation(this.contract.call(method, ...args))
      .setTimeout(60)
      .build();

    const prepared = await this.server.prepareTransaction(tx);
    return prepared.toXDR();
  }

  private async simulateRead(
    method: string,
    args: xdr.ScVal[]
  ): Promise<any | null> {
    const dummyAccount = {
      accountId: () => READ_SOURCE_ACCOUNT,
      sequenceNumber: () => "0",
      incrementSequenceNumber: () => {},
    };

    const tx = new TransactionBuilder(dummyAccount as any, {
      fee: "100",
      networkPassphrase: this.networkPassphrase,
    })
      .addOperation(this.contract.call(method, ...args))
      .setTimeout(30)
      .build();

    const sim = await this.server.simulateTransaction(tx);
    if (!SorobanRpc.Api.isSimulationSuccess(sim) || !sim.result?.retval) {
      return null;
    }
    return scValToNative(sim.result.retval);
  }

  private mapCircle(raw: any): Circle {
    const statusMap: Record<number, CircleStatus> = {
      0: "Open",
      1: "Active",
      2: "Completed",
    };
    const rawStatus = Array.isArray(raw.status) ? raw.status[0] : raw.status;
    const status: CircleStatus =
      typeof rawStatus === "number"
        ? (statusMap[rawStatus] ?? "Open")
        : (String(rawStatus) as CircleStatus);

    return {
      id: BigInt(raw.id),
      name: String(raw.name),
      creator: String(raw.creator),
      token: String(raw.token),
      contributionAmount: BigInt(raw.contribution_amount),
      collateralAmount: BigInt(raw.collateral_amount),
      maxMembers: Number(raw.max_members),
      roundDurationSecs: BigInt(raw.round_duration_secs),
      currentRound: Number(raw.current_round),
      roundDeadline: BigInt(raw.round_deadline),
      status,
      members: (raw.members ?? []).map(String),
      totalDistributed: BigInt(raw.total_distributed ?? 0),
    };
  }
}
