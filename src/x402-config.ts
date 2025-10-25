import axios from "axios";
import { DEFAULT_REQUIRED_PAYMENT_AMOUNT, NETWORK, signer } from "./x402";
import type { ContractAddresses } from "./x402-types";

export function build402Response(
  resource: string,
  error: string,
  addresses: ContractAddresses
) {
  return {
    x402Version: 1,
    error,
    accepts: [
      {
        scheme: "exact",
        network: NETWORK,
        maxAmountRequired: DEFAULT_REQUIRED_PAYMENT_AMOUNT.toString(),
        resource,
        description: `Payment required to access ${resource}`,
        mimeType: "application/json",
        payTo: signer.getAddress(),
        maxTimeoutSeconds: 300,
        asset: addresses.usdc,
        extra: { name: "TestUSDC", version: "1" },
      },
    ],
    facilitator: { url: "http://localhost:3002" },
  };
}

export async function getLoadedCA() {
  const response = await axios.get("http://localhost:42069/ca");
  return response.data;
}
