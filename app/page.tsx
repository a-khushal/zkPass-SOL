"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import TransgateConnect from "@zkpass/transgate-js-sdk";
import { Buffer } from "buffer"
import secp256k1 from "secp256k1"
import * as borsh from "borsh"
import sha3 from 'js-sha3'

class SolanaTaskStruct {
  task: string;
  schema: string;
  notary: string;

  constructor(fields: { task: string; schema: string; notary: string }) {
    this.task = fields.task;
    this.schema = fields.schema;
    this.notary = fields.notary;
  }
}

export default function HomePage() {
  const APP_ID = process.env.NEXT_PUBLIC_ZKPASS_APP_ID;
  const SCHEMA_ID = process.env.NEXT_PUBLIC_ZKPASS_SCHEMA_ID;

  if (!APP_ID || !SCHEMA_ID) {
    alert('ZKPass environment variables not found');
    return;
  }

  const wallet = useWallet();
  const SolanaTaskSchema = new Map([
    [SolanaTaskStruct, {
      kind: "struct",
      fields: [
        ["task", "string"],
        ["schema", "string"],
        ["notary", "string"],
      ],
    }],
  ]);

  function hexToBytes(hex: string): Uint8Array {
    return Uint8Array.from(Buffer.from(hex.replace(/^0x/, ""), "hex"));
  }

  const generateProof = async () => {
    try {
      const connector = new TransgateConnect(APP_ID);

      const available = await connector.isTransgateAvailable();
      if (!available) {
        alert("zkPass extension not found. Please install it.");
        return;
      }

      const address = wallet.publicKey?.toBase58();
      if (!address) {
        alert("connect your wallet");
        return;
      }

      const res: any = await connector.launchWithSolana(SCHEMA_ID, address);
      const { taskId, allocatorSignature, validatorAddress } = res
      const sig_bytes = hexToBytes(allocatorSignature.slice(2));
      const signatureBytes = sig_bytes.slice(0, 64);
      const recoverId = Array.from(sig_bytes.slice(64))[0];
      const message = new SolanaTaskStruct({
        task: taskId,
        schema: SCHEMA_ID,
        notary: validatorAddress,
      });

      const plaintext = borsh.serialize(SolanaTaskSchema, message);
      const plaintextHash = Buffer.from(sha3.keccak_256.digest(Buffer.from(plaintext)));
      const pubKey = secp256k1.ecdsaRecover(signatureBytes, recoverId, plaintextHash, false);

      const pubkeyHash = sha3.keccak_256.create();
      pubkeyHash.update(pubKey.slice(1));
      const hashed = Buffer.from(pubkeyHash.digest());
      const recoveredAddressBytes = hashed.slice(-20);
      const recoveredAddress = recoveredAddressBytes.toString("hex").toLowerCase();
      const allocatorFromProof = res.allocatorAddress.replace(/^0x/, "").toLowerCase();

      console.log("Recovered Address:", recoveredAddress);
      console.log("Proof Allocator Address:", allocatorFromProof);

      const isValid = recoveredAddress === allocatorFromProof;
      if (isValid) {
        alert("It is valid mf");
      } else {
        alert("Not valid");
      }

      console.log("zkPass proof result:", res);
    } catch (err) {
      console.error("zkPass error:", err);
    }
  };

  return (
    <main className="p-6">
      <h1 className="text-2xl font-bold mb-4">zkPass Example (No Wallet)</h1>
      <button
        onClick={generateProof}
        className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:cursor-pointer"
      >
        Generate zkPass Proof
      </button>
    </main>
  );
}