import axios from "axios";
import type { NextFunction, Request, Response } from "express";
import { build402Response, getLoadedCA } from "./x402-config";
import {
  decodePaymentHeader,
  verifyTransferAuthorization,
} from "./x402-eip3009";
import { getPrivateKey } from "./x402-fromServer";
import { QuoteSigner } from "./x402-signer";
import type { ContractAddresses } from "./x402-types";

// Default constants
export let DEFAULT_REQUIRED_PAYMENT_AMOUNT = BigInt("1000"); // 0.001 USDC
export const NETWORK = "arbitrum-sepolia";
export const ARBITRUM_SEPOLIA_CHAIN_ID = 421614;
export const GAS_PRICE_MULTIPLIER = 1.2;
export const MAX_GAS_PRICE_GWEI = 100;
export let DEFAULT_MERCHANT_ID = "merchant_001";
export const DEFAULT_SETTLEMENT_URL = "http://localhost:42069/settlement";

// Global state (initialized once)
export const signer = new QuoteSigner(await getPrivateKey());
export let addresses: ContractAddresses | null = null;

interface X402MiddlewareOptions {
  merchantId?: string;
  minPaymentAmount?: bigint;
  settlementUrl?: string;
  network?: string;
  chainId?: number;
}

export async function x402Middleware(
  req: Request,
  res: Response,
  next: NextFunction,
  options: X402MiddlewareOptions = {}
) {
  const {
    merchantId = DEFAULT_MERCHANT_ID,
    minPaymentAmount = DEFAULT_REQUIRED_PAYMENT_AMOUNT,
    settlementUrl = DEFAULT_SETTLEMENT_URL,
    network = NETWORK,
    chainId = ARBITRUM_SEPOLIA_CHAIN_ID,
  } = options;

  DEFAULT_MERCHANT_ID = merchantId;
  DEFAULT_REQUIRED_PAYMENT_AMOUNT = minPaymentAmount;

  try {
    // Initialize contract addresses if not already loaded
    if (addresses === null) {
      addresses = (await getLoadedCA()) as ContractAddresses;
    }

    //@ts-ignore bun shit
    const paymentHeader = req.headers["x-payment"] as string;

    // === 1️⃣ No payment header → return 402
    if (!paymentHeader) {
      return res
        .status(402)
        .json(build402Response(req.url, "Payment Required", addresses));
    }

    // === 2️⃣ Decode payment
    const paymentPayload = decodePaymentHeader(paymentHeader);
    if (!paymentPayload) {
      return res
        .status(402)
        .json(
          build402Response(
            req.path,
            "Invalid X-Payment header format",
            addresses
          )
        );
    }

    // === 3️⃣ Check network + scheme
    if (
      paymentPayload.scheme !== "exact" ||
      paymentPayload.network !== network
    ) {
      return res
        .status(402)
        .json(
          build402Response(
            req.path,
            "Unsupported payment scheme or network",
            addresses
          )
        );
    }

    // === 4️⃣ Check amount
    const paymentAmount = BigInt(paymentPayload.payload.value);
    if (paymentAmount < minPaymentAmount) {
      return res
        .status(402)
        .json(
          build402Response(req.url, "Insufficient payment amount", addresses)
        );
    }

    // === 5️⃣ Check recipient
    if (
      paymentPayload.payload.to.toLowerCase() !==
      signer.getAddress().toLowerCase()
    ) {
      return res
        .status(402)
        .json(
          build402Response(req.url, "Payment recipient mismatch", addresses)
        );
    }

    // === 6️⃣ Verify signature (EIP-3009)
    const authorization = {
      from: paymentPayload.payload.from,
      to: paymentPayload.payload.to,
      value: paymentPayload.payload.value,
      validAfter: paymentPayload.payload.validAfter,
      validBefore: paymentPayload.payload.validBefore,
      nonce: paymentPayload.payload.nonce,
    };

    const signature = {
      v: paymentPayload.payload.v,
      r: paymentPayload.payload.r,
      s: paymentPayload.payload.s,
    };

    const recoveredSigner = await verifyTransferAuthorization(
      authorization,
      signature,
      addresses.usdc,
      "TestUSDC",
      "1",
      chainId
    );

    if (
      !recoveredSigner ||
      recoveredSigner.toLowerCase() !==
        paymentPayload.payload.from.toLowerCase()
    ) {
      return res
        .status(402)
        .json(
          build402Response(req.path, "Invalid payment signature", addresses)
        );
    }

    // === 7️⃣ Time window validation
    const now = Math.floor(Date.now() / 1000);
    if (
      now < paymentPayload.payload.validAfter ||
      now > paymentPayload.payload.validBefore
    ) {
      return res
        .status(402)
        .json(
          build402Response(
            req.path,
            "Payment authorization expired or not yet valid",
            addresses
          )
        );
    }

    // === 8️⃣ Submit payment to settlement service
    const response = await axios.post(settlementUrl, paymentPayload, {
      headers: {
        "Content-Type": "application/json",
        "merchant-id": merchantId,
      },
    });

    const { sucess, transactionHash } = response.data.result;

    // === 9️⃣ Attach payment info to request
    (req as any).paymentInfo = {
      from: paymentPayload.payload.from,
      amount: paymentPayload.payload.value,
      token: addresses.usdc,
      settled: sucess,
      transactionHash: transactionHash || null,
    };

    // === 🔟 Add X-Payment-Response header (for x402 spec)
    const paymentResponse = {
      status: sucess ? "completed" : "verified",
      transactionHash: transactionHash || null,
      amount: paymentPayload.payload.value,
      token: addresses.usdc,
      settled: sucess,
    };

    res.setHeader(
      "X-Payment-Response",
      Buffer.from(JSON.stringify(paymentResponse)).toString("base64")
    );

    // Pass control to next handler
    next();
  } catch (err) {
    console.error("x402Middleware error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Helper function to create configured middleware
export function createX402Middleware(options: X402MiddlewareOptions = {}) {
  return (req: Request, res: Response, next: NextFunction) => {
    return x402Middleware(req, res, next, options);
  };
}
