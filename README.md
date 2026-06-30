# Interactive Crypto Simulator

MVP implementation for a guided crypto learning mission on Ethereum Sepolia.

## Stack

- Next.js App Router, React, TypeScript, TailwindCSS
- Privy embedded wallet login
- Zustand client mission state
- Supabase server-side persistence through API routes
- Driver.js guided highlights
- Viem for Sepolia reads/writes

## Local Setup

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local` and fill in Privy, Supabase, Sepolia, LEARN, Faucet, and Alice values.
3. Apply `supabase/migrations/20260629221600_initial_schema.sql` to the Supabase project.
4. Run `npm run dev`.

The UI includes simulated fallbacks for the send and explorer steps when chain contract addresses are left as zero addresses, but Privy and Supabase configuration are required for authenticated API writes.
