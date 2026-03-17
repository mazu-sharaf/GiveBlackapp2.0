export interface PaymentSheetParams {
  clientSecret: string;
  customerId: string;
  ephemeralKey: string;
  merchantName?: string;
}

export async function confirmStripePayment(
  _clientSecret: string,
  _paymentMethodType?: string,
  _paymentSheetParams?: PaymentSheetParams
): Promise<{ error?: { message: string } }> {
  return {
    error: {
      // Signal to the caller that native Stripe isn't available
      // so it can fall back to web checkout.
      message: "NATIVE_UNAVAILABLE",
    },
  };
}
