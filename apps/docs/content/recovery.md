# Collect money without zkpay

The contract behind a payment address pays the wallet in the payment id, and anyone can tell it to. If every zkpay server went away, you could still collect your money with the payment id, a public RPC endpoint and a wallet with a little of the network's coin.

Keep the full `zkpay1...` id of every payment. It is the one thing that nobody can rebuild from the chain. With an account you can download all of them from [Recovery kit](https://app.zkpay.cc/settings/recovery-kit) in the dashboard.

## With the command line

`zkpay-recover` needs Node.js 26 or newer. Look at the payment first:

```sh
npx zkpay-recover@2.10.0 show <id>
npx zkpay-recover@2.10.0 balances <id> --rpc <url>
```

Then move the money to your wallet:

```sh
npx zkpay-recover@2.10.0 sweep <id> --rpc <url> --key prompt
```

The key only signs the transaction and pays for it. `--key prompt` asks for it, so it does not end up in the history of your shell. It does not have to be the key of the wallet that receives the money, so use one that holds nothing else.

With a hardware wallet, use `--print-unsigned --sender <address>` instead of `--key`. The command then prints the transaction, and you sign it yourself.

## By hand

The [recovery guide](https://github.com/zkpaycc/spec/blob/main/recovery/README.md) needs none of our packages. It has a script that decodes an id, the commands for `cast` and `sui`, and the layout of the Solana instruction.

## What it costs

You pay the network fee. On Solana, that wallet also pays about 0.00075 SOL to open a token account when your wallet has never held the coin before. The contract still keeps the 0.5% fee, and it cannot send the rest anywhere but to your wallet.
