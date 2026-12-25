# Recovery without zkpay

If every zkpay server went away, you could still collect your money. All it takes is the payment id, any public RPC for the network and a wallet with a little gas. Anyone can start the sweep, because the contract only pays the destination in the id and the 0.5% fee.

So keep the full `zkpay1...` id of every payment. It is the one thing you cannot rebuild from the chain.

## With the command line

`zkpay-recover` needs Node.js 26. Look before you send:

```sh
npx zkpay-recover@2.2.0 show <id>
npx zkpay-recover@2.2.0 balances <id> --rpc <url>
```

Then sweep. The key only pays for gas and never goes on the command line itself:

```sh
npx zkpay-recover@2.2.0 sweep <id> --rpc <url> --key prompt
```

With a hardware wallet, use `--print-unsigned --sender <address>` instead of `--key`, where the address is the wallet that signs, and sign the transaction yourself.

## By hand

The [recovery guide](https://github.com/zkpaycc/spec/blob/main/recovery/README.md) in the spec repo has a script that decodes an id (Node.js 26, no packages), the commands for `cast` and `sui`, and the layout of the Solana instruction, which takes a few lines of code to send.
