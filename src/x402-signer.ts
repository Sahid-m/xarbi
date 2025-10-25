import { encodePacked, keccak256 } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { ARBITRUM_SEPOLIA_CHAIN_ID } from "./x402";
import { EIP712_DOMAIN, EIP712_TYPES, type QuoteStruct } from "./x402-types";

export class QuoteSigner {
  private account: ReturnType<typeof privateKeyToAccount>;

  constructor(privateKey: `0x${string}`) {
    this.account = privateKeyToAccount(privateKey);
  }

  /**
   * Sign a quote using EIP-712
   */
  async signQuote(
    quote: QuoteStruct,
    verifyingContract: `0x${string}`
  ): Promise<{
    signature: `0x${string}`;
    signer: `0x${string}`;
  }> {
    // Create EIP-712 domain with the verifying contract
    const domain = {
      ...EIP712_DOMAIN,
      chainId: ARBITRUM_SEPOLIA_CHAIN_ID,
      verifyingContract,
    };

    // Sign the typed data
    const signature = await this.account.signTypedData({
      domain,
      types: EIP712_TYPES,
      primaryType: "Quote",
      message: quote,
    });

    return {
      signature,
      signer: this.account.address,
    };
  }

  /**
   * Get the signer address
   */
  getAddress(): `0x${string}` {
    return this.account.address;
  }

  /**
   * Compute intent hash from canonical JSON
   */
  computeIntentHash(intent: any): `0x${string}` {
    const canonical = JSON.stringify(intent, Object.keys(intent).sort());
    return keccak256(encodePacked(["string"], [canonical]));
  }
}
