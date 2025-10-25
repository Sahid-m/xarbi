import axios from "axios";
import { DEFAULT_MERCHANT_ID } from "./x402";

let privateKey: `0x${string}`;

export async function getPrivateKey(): Promise<`0x${string}`> {
  // If we already have it cached, return it immediately
  if (privateKey) {
    return privateKey;
  }

  try {
    const response = await axios.get("http://localhost:42069/merchantKey", {
      headers: {
        "merchant-id": DEFAULT_MERCHANT_ID,
      },
    });

    privateKey = response.data.privateKey;
    // console.log("✅ Private key cached in memory");

    return privateKey;
  } catch (error) {
    console.error("Failed to fetch merchant key:", error);
    throw new Error("Failed to fetch merchant key");
  }
}
