export interface PaymentSheetParams {
  clientSecret: string;
  customerId: string;
  ephemeralKey: string;
  merchantName?: string;
}

let stripeModule: typeof import("@stripe/stripe-react-native") | null = null;
let stripeLoadAttempted = false;
let stripeAvailable = false;

async function loadStripe(): Promise<boolean> {
  if (stripeLoadAttempted) return stripeAvailable;
  stripeLoadAttempted = true;
  try {
    stripeModule = await import("@stripe/stripe-react-native");
    stripeAvailable = true;
  } catch {
    stripeAvailable = false;
  }
  return stripeAvailable;
}

export async function isNativeStripeAvailable(): Promise<boolean> {
  return loadStripe();
}

export async function initNativeStripe(publishableKey: string): Promise<void> {
  const available = await loadStripe();
  if (!available || !stripeModule) return;
  try {
    await stripeModule.initStripe({ publishableKey, merchantIdentifier: "merchant.com.giveblack" });
  } catch {
    stripeAvailable = false;
  }
}

export async function confirmStripePayment(
  _clientSecret: string,
  _paymentMethodType?: string,
  params?: PaymentSheetParams
): Promise<{ error?: { message: string } }> {
  const available = await loadStripe();
  if (!available || !stripeModule || !params) {
    return { error: { message: "NATIVE_UNAVAILABLE" } };
  }

  try {
    const initResult = await stripeModule.initPaymentSheet({
      paymentIntentClientSecret: params.clientSecret,
      customerEphemeralKeySecret: params.ephemeralKey,
      customerId: params.customerId,
      merchantDisplayName: params.merchantName || "GiveBlack",
      allowsDelayedPaymentMethods: false,
    });

    if (initResult.error) {
      if (
        initResult.error.message?.includes("development build") ||
        initResult.error.message?.includes("native module") ||
        initResult.error.code === "Failed"
      ) {
        return { error: { message: "NATIVE_UNAVAILABLE" } };
      }
      return { error: { message: initResult.error.message } };
    }

    const presentResult = await stripeModule.presentPaymentSheet();

    if (presentResult.error) {
      if (presentResult.error.code === "Canceled") {
        return { error: { message: "PAYMENT_CANCELED" } };
      }
      return { error: { message: presentResult.error.message } };
    }

    return {};
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("not available") || msg.includes("native module") || msg.includes("development build")) {
      return { error: { message: "NATIVE_UNAVAILABLE" } };
    }
    return { error: { message: msg } };
  }
}
