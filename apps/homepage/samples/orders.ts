interface Orders {
  savePayment(orderId: string, paymentId: string): Promise<void>;
  hasPayment(paymentId: string): Promise<boolean>;
  shipOnce(paymentId: string): Promise<void>;
}

/** Stands for the database of whoever reads `shop.ts`. */
export declare const orders: Orders;
