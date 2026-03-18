export interface PaymentSheetParams {
  clientSecret: string;
  customerId: string;
  ephemeralKey: string;
  merchantName?: string;
}

export async function isNativeStripeAvailable(): Promise<boolean> {
  return false;
}

export async function initNativeStripe(_publishableKey: string): Promise<void> {
}

export async function confirmStripePayment(
  _clientSecret: string,
  _paymentMethodType?: string,
  _params?: PaymentSheetParams
): Promise<{ error?: { message: string } }> {
  return { error: { message: "NATIVE_UNAVAILABLE" } };
}
