import React, { useState, useEffect, useRef } from "react";
import { View, Text, TextInput, StyleSheet, Pressable, Alert, ActivityIndicator, ScrollView, KeyboardAvoidingView, Platform, Animated, Switch, Share } from "react-native";
import { useSafeInsets } from "@/lib/safe-area";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { useThemeColors } from "@/context/ThemeContext";
import { apiPost, getApiUrl } from "@/lib/query-client";
import { confirmStripePayment, isNativeStripeAvailable } from "@/lib/stripe-confirm";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import * as Print from "expo-print";
import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";
import AppHeader from "@/components/AppHeader";
import Confetti from "@/components/Confetti";

const PRESET_AMOUNTS = [5, 10, 25, 50, 100, 200];
const PLATFORM_FEE_RATE = 0.03;
const DEFAULT_EDUCATION_RATE = 0.05;
const DEFAULT_ENDOWMENT_RATE = 0.01;

type Step = "amount" | "fees" | "processing" | "success" | "error";

function generateReference() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let result = "GB-";
  for (let i = 0; i < 8; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

function buildReceiptHtml(params: {
  donorName: string;
  orgName: string;
  dateStr: string;
  reference: string;
  orgAmount: number;
  platformFee: number;
  educationContribution: number;
  endowmentContribution: number;
  totalCharged: number;
}) {
  const rows = [
    { label: "Donor", value: params.donorName },
    { label: "Organization", value: params.orgName },
    { label: "Date", value: params.dateStr },
    { label: "Reference", value: params.reference },
  ];

  const feeRows = [
    { label: `Amount to ${params.orgName}`, value: `$${params.orgAmount.toFixed(2)}`, color: "#059669" },
    { label: "Platform Fee (3%)", value: `$${params.platformFee.toFixed(2)}`, color: "#333" },
  ];
  if (params.educationContribution > 0) {
    feeRows.push({ label: "Education Reinvestment", value: `$${params.educationContribution.toFixed(2)}`, color: "#333" });
  }
  if (params.endowmentContribution > 0) {
    feeRows.push({ label: "Education Endowment", value: `$${params.endowmentContribution.toFixed(2)}`, color: "#333" });
  }

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;margin:0;padding:40px 24px;background:#fff;color:#111;}
  .header{text-align:center;margin-bottom:32px;}
  .check{width:64px;height:64px;border:3px solid #059669;border-radius:50%;display:flex;align-items:center;justify-content:center;margin:0 auto 16px;font-size:32px;color:#059669;}
  h1{font-size:24px;margin:0 0 4px;}
  .sub{color:#666;font-size:14px;}
  .card{background:#f9fafb;border-radius:12px;padding:20px;margin-bottom:24px;}
  .brand-row{display:flex;align-items:center;gap:10px;margin-bottom:12px;}
  .badge{width:36px;height:36px;background:#059669;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:13px;}
  .brand-name{font-weight:700;font-size:15px;}
  .brand-label{font-size:10px;letter-spacing:1px;color:#666;text-transform:uppercase;}
  .divider{height:1px;background:#e5e7eb;margin:12px 0;}
  .row{display:flex;justify-content:space-between;padding:6px 0;font-size:13px;}
  .row .label{color:#666;}
  .row .val{font-weight:600;}
  .total .val{font-size:18px;font-weight:700;}
</style></head><body>
<div class="header">
  <div class="check">✓</div>
  <h1>Donation Complete</h1>
  <p class="sub">Thank you for your generosity</p>
</div>
<div class="card">
  <div class="brand-row">
    <div class="badge">GB</div>
    <div><div class="brand-name">GiveBlack</div><div class="brand-label">Donation Receipt</div></div>
  </div>
  <div class="divider"></div>
  ${rows.map(r => `<div class="row"><span class="label">${r.label}</span><span class="val">${r.value}</span></div>`).join("")}
  <div class="divider"></div>
  ${feeRows.map(r => `<div class="row"><span class="label">${r.label}</span><span class="val" style="color:${r.color}">${r.value}</span></div>`).join("")}
  <div class="divider"></div>
  <div class="row total"><span class="label" style="font-weight:700">Total Charged</span><span class="val">$${params.totalCharged.toFixed(2)}</span></div>
</div>
</body></html>`;
}

export default function DonateScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const insets = useSafeInsets();
  const c = useThemeColors();
  const { organizations } = useApp();
  const { user, isAuthenticated, isGuest, session } = useAuth();
  const org = organizations.find((o) => o.id === orgId);

  const [amount, setAmount] = useState<string>("10");
  const [customAmount, setCustomAmount] = useState<string>("");
  const [selectedPreset, setSelectedPreset] = useState<number | null>(10);
  const [step, setStep] = useState<Step>("amount");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"native" | "web" | null>(null);

  const [educationEnabled, setEducationEnabled] = useState(true);
  const [educationRate, setEducationRate] = useState(DEFAULT_EDUCATION_RATE);
  const [endowmentEnabled, setEndowmentEnabled] = useState(true);
  const [endowmentRate, setEndowmentRate] = useState(DEFAULT_ENDOWMENT_RATE);

  const [donationRef, setDonationRef] = useState("");

  const checkmarkScale = useRef(new Animated.Value(0)).current;
  const checkmarkOpacity = useRef(new Animated.Value(0)).current;
  const contentSlide = useRef(new Animated.Value(30)).current;
  const contentOpacity = useRef(new Animated.Value(0)).current;

  const numericAmount = Number(amount) || 0;
  const platformFee = Math.round(numericAmount * PLATFORM_FEE_RATE * 100) / 100;
  const educationContribution = educationEnabled ? Math.round(numericAmount * educationRate * 100) / 100 : 0;
  const endowmentContribution = endowmentEnabled ? Math.round(numericAmount * endowmentRate * 100) / 100 : 0;
  const orgAmount = Math.round((numericAmount - platformFee - educationContribution - endowmentContribution) * 100) / 100;
  const totalCharged = numericAmount;

  useEffect(() => {
    if (step === "success") {
      setDonationRef(generateReference());
      Animated.sequence([
        Animated.parallel([
          Animated.spring(checkmarkScale, {
            toValue: 1,
            friction: 4,
            tension: 60,
            useNativeDriver: true,
          }),
          Animated.timing(checkmarkOpacity, {
            toValue: 1,
            duration: 400,
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(contentSlide, {
            toValue: 0,
            duration: 500,
            useNativeDriver: true,
          }),
          Animated.timing(contentOpacity, {
            toValue: 1,
            duration: 500,
            useNativeDriver: true,
          }),
        ]),
      ]).start();
    }
  }, [step]);

  if (!org) {
    return (
      <View style={[styles.container, { backgroundColor: c.background }]}>
        <AppHeader showBack title="Donate" showSearch={false} />
        <View style={styles.centerContent}>
          <Text style={{ color: c.textMuted }}>Campaign not found</Text>
        </View>
      </View>
    );
  }

  if (!isAuthenticated || isGuest || !session?.accessToken) {
    return (
      <View style={[styles.container, { backgroundColor: c.background }]}>
        <AppHeader showBack title="Donate" showSearch={false} />
        <View style={styles.centerContent}>
          <Ionicons name="lock-closed-outline" size={48} color={c.textMuted} />
          <Text style={[styles.centerText, { color: c.text }]}>Please sign in to donate</Text>
          <Pressable style={[styles.btn, { backgroundColor: c.green }]} onPress={() => router.push("/(auth)/donor-login")}>
            <Text style={styles.btnText}>Sign In</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  function selectPreset(value: number) {
    setSelectedPreset(value);
    setAmount(value.toString());
    setCustomAmount("");
  }

  function handleCustomAmount(text: string) {
    setCustomAmount(text);
    setSelectedPreset(null);
    setAmount(text);
  }

  async function attemptNativePayment(token: string, value: number): Promise<"success" | "canceled" | "unavailable" | "error"> {
    try {
      const intentRes = await apiPost<{
        clientSecret: string;
        paymentIntentId: string;
        customerId: string;
        ephemeralKey: string;
      }>(
        "/api/payments/create-intent",
        { orgId: org!.id, amount: value },
        token
      );

      const result = await confirmStripePayment(
        intentRes.clientSecret,
        "card",
        {
          clientSecret: intentRes.clientSecret,
          customerId: intentRes.customerId,
          ephemeralKey: intentRes.ephemeralKey,
          merchantName: "GiveBlack",
        }
      );

      if (result.error) {
        if (result.error.message === "NATIVE_UNAVAILABLE") {
          return "unavailable";
        }
        if (result.error.message === "PAYMENT_CANCELED") {
          return "canceled";
        }
        setErrorMsg(result.error.message);
        return "error";
      }

      return "success";
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes("NATIVE_UNAVAILABLE") || msg.includes("native module") || msg.includes("development build")) {
        return "unavailable";
      }
      setErrorMsg(msg);
      return "error";
    }
  }

  async function attemptWebPayment(token: string, value: number): Promise<"success" | "canceled" | "error"> {
    try {
      const returnUrl = Linking.createURL("/checkout-result");

      const checkoutRes = await apiPost<{
        url?: string;
        sessionId?: string;
      }>(
        "/api/payments/donate-checkout",
        { orgId: org!.id, amount: value, returnUrl },
        token
      );

      if (!checkoutRes.url) {
        setErrorMsg("Payment service unavailable. Please try again.");
        return "error";
      }

      const browserResult = await WebBrowser.openAuthSessionAsync(checkoutRes.url, returnUrl);
      if (browserResult.type === "cancel") {
        return "canceled";
      }

      if (browserResult.type === "success" && browserResult.url) {
        const url = new URL(browserResult.url);
        const cancelled = url.searchParams.get("cancelled");
        if (cancelled === "1") {
          return "canceled";
        }

        const sessionId = url.searchParams.get("session_id");
        if (sessionId) {
          try {
            const base = getApiUrl().replace(/\/$/, "");
            const statusRes = await fetch(`${base}/api/payments/checkout-status?session_id=${encodeURIComponent(sessionId)}`);
            if (statusRes.ok) {
              const data = await statusRes.json();
              if (data.paymentStatus === "paid") {
                return "success";
              }
              setErrorMsg("Payment was not completed. Please try again.");
              return "error";
            }
          } catch {}
        }
        setErrorMsg("Could not verify payment. Please check your email for confirmation.");
        return "error";
      }

      setErrorMsg("Payment window was closed. Please try again.");
      return "error";
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setErrorMsg(msg);
      return "error";
    }
  }

  async function handleDonate() {
    const value = Number(amount);
    if (!value || value <= 0) {
      Alert.alert("Invalid amount", "Please enter a valid donation amount.");
      return;
    }
    if (value < 1) {
      Alert.alert("Minimum donation", "Minimum donation amount is $1.");
      return;
    }

    setLoading(true);
    setStep("processing");
    setErrorMsg("");

    const token = session!.accessToken;

    const nativeAvailable = await isNativeStripeAvailable();
    if (nativeAvailable && Platform.OS !== "web") {
      setPaymentMethod("native");
      const nativeResult = await attemptNativePayment(token, value);

      if (nativeResult === "success") {
        setStep("success");
        setLoading(false);
        return;
      }

      if (nativeResult === "canceled") {
        setStep("amount");
        setLoading(false);
        return;
      }

      if (nativeResult === "error") {
        setStep("error");
        setLoading(false);
        return;
      }
    }

    setPaymentMethod("web");
    const webResult = await attemptWebPayment(token, value);

    if (webResult === "success") {
      setStep("success");
    } else if (webResult === "canceled") {
      setStep("amount");
    } else {
      setStep("error");
    }
    setLoading(false);
  }

  const today = new Date();
  const dateStr = today.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const donorName = isAnonymous ? "Anonymous" : (user?.fullName || user?.email || "Donor");

  async function handleDownloadReceipt() {
    try {
      const html = buildReceiptHtml({
        donorName,
        orgName: org!.name,
        dateStr,
        reference: donationRef,
        orgAmount,
        platformFee,
        educationContribution,
        endowmentContribution,
        totalCharged,
      });

      const { uri } = await Print.printToFileAsync({ html, base64: false });

      if (Platform.OS === "web") {
        const link = document.createElement("a");
        link.href = uri;
        link.download = `GiveBlack-Receipt-${donationRef}.pdf`;
        link.click();
        return;
      }

      const newUri = `${FileSystem.documentDirectory}GiveBlack-Receipt-${donationRef}.pdf`;
      await FileSystem.moveAsync({ from: uri, to: newUri });

      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(newUri, {
          mimeType: "application/pdf",
          dialogTitle: "Save Donation Receipt",
          UTI: "com.adobe.pdf",
        });
      } else {
        Alert.alert("Saved", `Receipt saved to ${newUri}`);
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Could not generate receipt";
      Alert.alert("Error", msg);
    }
  }

  async function handleShareReceipt() {
    try {
      const shareMessage = `I just donated $${totalCharged.toFixed(2)} to ${org!.name} through GiveBlack! 🖤\n\nAmount to ${org!.name}: $${orgAmount.toFixed(2)}\nReference: ${donationRef}\n\nSupport Black education at giveblackapp.com`;

      if (Platform.OS === "web") {
        if (navigator.share) {
          await navigator.share({ title: "GiveBlack Donation", text: shareMessage });
        } else {
          await navigator.clipboard.writeText(shareMessage);
          Alert.alert("Copied!", "Receipt details copied to clipboard.");
        }
        return;
      }

      await Share.share({
        message: shareMessage,
        title: "GiveBlack Donation Receipt",
      });
    } catch {}
  }

  if (step === "success") {
    return (
      <View style={[styles.container, { backgroundColor: c.background }]}>
        <Confetti />
        <ScrollView contentContainerStyle={styles.receiptContainer}>
          <Animated.View
            style={[
              styles.checkCircle,
              {
                borderColor: c.green,
                transform: [{ scale: checkmarkScale }],
                opacity: checkmarkOpacity,
              },
            ]}
          >
            <Ionicons name="checkmark" size={48} color={c.green} />
          </Animated.View>

          <Animated.View
            style={{
              opacity: contentOpacity,
              transform: [{ translateY: contentSlide }],
              alignItems: "center",
              width: "100%",
            }}
          >
            <Text style={[styles.receiptTitle, { color: c.text }]}>Donation Complete</Text>
            <Text style={[styles.receiptSubtitle, { color: c.textMuted }]}>Thank you for your generosity</Text>

            <View style={[styles.receiptCard, { backgroundColor: c.cardBg }]}>
              <View style={styles.receiptHeader}>
                <View style={[styles.gbBadge, { backgroundColor: c.green }]}>
                  <Text style={styles.gbBadgeText}>GB</Text>
                </View>
                <View>
                  <Text style={[styles.receiptBrand, { color: c.text }]}>GiveBlack</Text>
                  <Text style={[styles.receiptLabel, { color: c.textMuted }]}>DONATION RECEIPT</Text>
                </View>
              </View>

              <View style={[styles.receiptDivider, { backgroundColor: c.border }]} />

              <View style={styles.receiptRow}>
                <Text style={[styles.receiptRowLabel, { color: c.textMuted }]}>Donor</Text>
                <Text style={[styles.receiptRowValue, { color: c.text }]}>{donorName}</Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={[styles.receiptRowLabel, { color: c.textMuted }]}>Organization</Text>
                <Text style={[styles.receiptRowValue, { color: c.text }]}>{org!.name}</Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={[styles.receiptRowLabel, { color: c.textMuted }]}>Date</Text>
                <Text style={[styles.receiptRowValue, { color: c.text }]}>{dateStr}</Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={[styles.receiptRowLabel, { color: c.textMuted }]}>Reference</Text>
                <Text style={[styles.receiptRowValue, { color: c.text }]}>{donationRef}</Text>
              </View>

              <View style={[styles.receiptDivider, { backgroundColor: c.border }]} />

              <View style={styles.receiptRow}>
                <Text style={[styles.receiptRowLabel, { color: c.textMuted }]}>Amount to {org!.name}</Text>
                <Text style={[styles.receiptRowValue, { color: c.green }]}>${orgAmount.toFixed(2)}</Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={[styles.receiptRowLabel, { color: c.textMuted }]}>Platform Fee (3%)</Text>
                <Text style={[styles.receiptRowValue, { color: c.text }]}>${platformFee.toFixed(2)}</Text>
              </View>
              {educationContribution > 0 && (
                <View style={styles.receiptRow}>
                  <Text style={[styles.receiptRowLabel, { color: c.textMuted }]}>Education Reinvestment</Text>
                  <Text style={[styles.receiptRowValue, { color: c.text }]}>${educationContribution.toFixed(2)}</Text>
                </View>
              )}
              {endowmentContribution > 0 && (
                <View style={styles.receiptRow}>
                  <Text style={[styles.receiptRowLabel, { color: c.textMuted }]}>Education Endowment</Text>
                  <Text style={[styles.receiptRowValue, { color: c.text }]}>${endowmentContribution.toFixed(2)}</Text>
                </View>
              )}

              <View style={[styles.receiptDivider, { backgroundColor: c.border }]} />

              <View style={styles.receiptRow}>
                <Text style={[styles.receiptTotalLabel, { color: c.text }]}>Total Charged</Text>
                <Text style={[styles.receiptTotalValue, { color: c.text }]}>${totalCharged.toFixed(2)}</Text>
              </View>
            </View>

            <View style={styles.receiptActions}>
              <Pressable style={[styles.actionBtn, { backgroundColor: c.green }]} onPress={handleDownloadReceipt}>
                <Ionicons name="download-outline" size={18} color="#fff" />
                <Text style={styles.actionBtnText}>Download</Text>
              </Pressable>
              <Pressable style={[styles.actionBtnOutline, { borderColor: c.green }]} onPress={handleShareReceipt}>
                <Ionicons name="share-social-outline" size={18} color={c.green} />
                <Text style={[styles.actionBtnOutlineText, { color: c.green }]}>Share</Text>
              </Pressable>
            </View>

            <Pressable
              style={[styles.doneBtn, { backgroundColor: c.green }]}
              onPress={() => router.back()}
            >
              <Text style={styles.doneBtnText}>Done</Text>
            </Pressable>
          </Animated.View>
        </ScrollView>
      </View>
    );
  }

  if (step === "error") {
    return (
      <View style={[styles.container, { backgroundColor: c.background }]}>
        <AppHeader showBack title="Donate" showSearch={false} />
        <View style={[styles.centerContent, { paddingTop: 40 }]}>
          <View style={[styles.checkCircle, { borderColor: "#FF4444" }]}>
            <Ionicons name="close" size={48} color="#FF4444" />
          </View>
          <Text style={[styles.receiptTitle, { color: c.text }]}>Payment Failed</Text>
          <Text style={[styles.receiptSubtitle, { color: c.textMuted }]}>{errorMsg}</Text>
          <Pressable style={[styles.doneBtn, { backgroundColor: c.green }]} onPress={() => { setErrorMsg(""); setStep("amount"); }}>
            <Text style={styles.doneBtnText}>Try Again</Text>
          </Pressable>
          <Pressable style={{ marginTop: 12 }} onPress={() => router.back()}>
            <Text style={{ color: c.textMuted, fontFamily: "Poppins_500Medium" }}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (step === "processing") {
    return (
      <View style={[styles.container, { backgroundColor: c.background }]}>
        <AppHeader showBack title="Donate" showSearch={false} />
        <View style={[styles.centerContent, { paddingTop: 40 }]}>
          <ActivityIndicator size="large" color={c.green} />
          <Text style={[styles.receiptTitle, { color: c.text, marginTop: 16 }]}>Processing Payment...</Text>
          <Text style={[styles.receiptSubtitle, { color: c.textMuted }]}>
            {paymentMethod === "web" ? "Redirecting to secure checkout..." : "Please wait while we process your donation."}
          </Text>
        </View>
      </View>
    );
  }

  if (step === "fees") {
    return (
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <View style={[styles.container, { backgroundColor: c.background }]}>
          <AppHeader showBack title="Donate" showSearch={false} />
          <ScrollView style={styles.content} contentContainerStyle={{ paddingBottom: 40 }}>
            <View style={[styles.card, { backgroundColor: c.cardBg }]}>
              <Text style={[styles.sectionTitle, { color: c.text }]}>Fee Breakdown</Text>

              <View style={styles.feeRow}>
                <Text style={[styles.feeLabel, { color: c.textMuted }]}>Platform Fee (3%)</Text>
                <Text style={[styles.feeValue, { color: c.text }]}>${platformFee.toFixed(2)}</Text>
              </View>

              <View style={[styles.feeDivider, { backgroundColor: c.border }]} />

              <View style={styles.feeToggleRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.feeLabel, { color: c.text }]}>Reinvest in Black Education</Text>
                  <Text style={[styles.feePercent, { color: c.green }]}>{Math.round(educationRate * 100)}%</Text>
                </View>
                <Switch
                  value={educationEnabled}
                  onValueChange={setEducationEnabled}
                  trackColor={{ false: c.border, true: c.green }}
                  thumbColor="#fff"
                />
              </View>

              {educationEnabled && (
                <View style={styles.sliderRow}>
                  <Text style={[styles.sliderLabel, { color: c.textMuted }]}>0%</Text>
                  <View style={styles.dotSlider}>
                    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => (
                      <Pressable
                        key={val}
                        onPress={() => setEducationRate(val / 100)}
                        style={[
                          styles.sliderDot,
                          {
                            backgroundColor: val / 100 <= educationRate ? c.green : c.border,
                            width: val / 100 === educationRate ? 16 : 10,
                            height: val / 100 === educationRate ? 16 : 10,
                            borderRadius: val / 100 === educationRate ? 8 : 5,
                          },
                        ]}
                      />
                    ))}
                  </View>
                  <Text style={[styles.sliderLabel, { color: c.textMuted }]}>10%</Text>
                </View>
              )}

              <View style={styles.feeRow}>
                <Text style={[styles.feeLabel, { color: c.textMuted }]}>Education Contribution</Text>
                <Text style={[styles.feeValue, { color: c.text }]}>${educationContribution.toFixed(2)}</Text>
              </View>

              <View style={[styles.feeDivider, { backgroundColor: c.border }]} />

              <View style={styles.feeToggleRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.feeLabel, { color: c.text }]}>Education Endowment</Text>
                  <Text style={[styles.feePercent, { color: c.green }]}>{Math.round(endowmentRate * 100)}%</Text>
                </View>
                <Switch
                  value={endowmentEnabled}
                  onValueChange={setEndowmentEnabled}
                  trackColor={{ false: c.border, true: c.green }}
                  thumbColor="#fff"
                />
              </View>

              {endowmentEnabled && (
                <View style={styles.sliderRow}>
                  <Text style={[styles.sliderLabel, { color: c.textMuted }]}>0%</Text>
                  <View style={styles.dotSlider}>
                    {[0, 1, 2].map((val) => (
                      <Pressable
                        key={val}
                        onPress={() => setEndowmentRate(val / 100)}
                        style={[
                          styles.sliderDot,
                          {
                            backgroundColor: val / 100 <= endowmentRate ? c.green : c.border,
                            width: val / 100 === endowmentRate ? 16 : 10,
                            height: val / 100 === endowmentRate ? 16 : 10,
                            borderRadius: val / 100 === endowmentRate ? 8 : 5,
                          },
                        ]}
                      />
                    ))}
                  </View>
                  <Text style={[styles.sliderLabel, { color: c.textMuted }]}>2%</Text>
                </View>
              )}

              <View style={styles.feeRow}>
                <Text style={[styles.feeLabel, { color: c.textMuted }]}>Endowment Contribution</Text>
                <Text style={[styles.feeValue, { color: c.text }]}>${endowmentContribution.toFixed(2)}</Text>
              </View>

              <View style={[styles.feeDivider, { backgroundColor: c.border }]} />

              <View style={styles.feeRow}>
                <Text style={[styles.feeLabel, { color: c.green }]}>Amount to {org.name}</Text>
                <Text style={[styles.feeValue, { color: c.green }]}>${orgAmount.toFixed(2)}</Text>
              </View>
              <View style={styles.feeRow}>
                <Text style={[styles.totalLabel, { color: c.text }]}>Total</Text>
                <Text style={[styles.totalValue, { color: c.text }]}>${totalCharged.toFixed(2)}</Text>
              </View>
            </View>

            <Pressable
              style={[styles.donateBtn, { backgroundColor: c.green, opacity: loading ? 0.7 : 1 }]}
              onPress={handleDonate}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.donateBtnText}>Pay ${totalCharged.toFixed(2)}</Text>
              )}
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View style={[styles.container, { backgroundColor: c.background }]}>
        <AppHeader showBack title="Donate" showSearch={false} />

        <ScrollView style={styles.content} contentContainerStyle={{ paddingBottom: 40 }} keyboardDismissMode="interactive">
          <Text style={[styles.sectionTitle, { color: c.text }]}>Enter the Amount</Text>

          <View style={[styles.amountDisplay, { borderColor: c.green, backgroundColor: c.cardBg }]}>
            <Text style={[styles.amountText, { color: c.green }]}>${amount || "0"}</Text>
          </View>

          <View style={styles.presetGrid}>
            {PRESET_AMOUNTS.map((preset) => (
              <Pressable
                key={preset}
                style={[
                  styles.presetBtn,
                  { borderColor: c.border, backgroundColor: c.inputBg },
                  selectedPreset === preset && { borderColor: c.green, backgroundColor: c.green }
                ]}
                onPress={() => selectPreset(preset)}
              >
                <Text style={[styles.presetText, { color: c.text }, selectedPreset === preset && { color: "#fff", fontFamily: "Poppins_600SemiBold" }]}>
                  ${preset}
                </Text>
              </Pressable>
            ))}
          </View>

          <Pressable
            style={[styles.anonymousRow]}
            onPress={() => setIsAnonymous(!isAnonymous)}
          >
            <View style={[styles.checkbox, { borderColor: c.border }, isAnonymous && { backgroundColor: c.green, borderColor: c.green }]}>
              {isAnonymous && <Ionicons name="checkmark" size={14} color="#fff" />}
            </View>
            <Text style={[styles.anonymousText, { color: c.text }]}>Donate as anonymous</Text>
          </Pressable>

          <Pressable
            style={[styles.donateBtn, { backgroundColor: c.green, opacity: loading || !numericAmount ? 0.7 : 1 }]}
            onPress={() => setStep("fees")}
            disabled={!numericAmount}
          >
            <Text style={styles.donateBtnText}>Continue</Text>
          </Pressable>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flex: 1, padding: 20 },
  centerContent: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, paddingHorizontal: 40 },
  centerText: { fontFamily: "Poppins_600SemiBold", fontSize: 18, textAlign: "center" },
  btn: { paddingVertical: 14, paddingHorizontal: 32, borderRadius: 12, alignItems: "center" },
  btnText: { fontFamily: "Poppins_600SemiBold", fontSize: 16, color: "#fff" },

  sectionTitle: { fontFamily: "Poppins_700Bold", fontSize: 18, marginBottom: 16, textAlign: "center" },

  amountDisplay: {
    borderWidth: 2,
    borderRadius: 16,
    paddingVertical: 20,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  amountText: { fontFamily: "Poppins_700Bold", fontSize: 40 },

  presetGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 20 },
  presetBtn: {
    width: "31%",
    borderRadius: 12,
    borderWidth: 2,
    paddingVertical: 14,
    alignItems: "center",
    flexGrow: 1,
    flexBasis: "30%",
  },
  presetText: { fontFamily: "Poppins_500Medium", fontSize: 16 },

  anonymousRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 24 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  anonymousText: { fontFamily: "Poppins_400Regular", fontSize: 15 },

  card: { borderRadius: 16, padding: 20, marginBottom: 16 },

  feeRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 8 },
  feeLabel: { fontFamily: "Poppins_400Regular", fontSize: 14, flex: 1 },
  feeValue: { fontFamily: "Poppins_600SemiBold", fontSize: 14 },
  feePercent: { fontFamily: "Poppins_500Medium", fontSize: 13, marginTop: 2 },
  feeDivider: { height: 1, marginVertical: 8 },
  feeToggleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 8 },

  sliderRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8 },
  sliderLabel: { fontFamily: "Poppins_400Regular", fontSize: 12 },
  dotSlider: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sliderDot: { borderRadius: 5 },

  totalLabel: { fontFamily: "Poppins_700Bold", fontSize: 15 },
  totalValue: { fontFamily: "Poppins_700Bold", fontSize: 15 },

  donateBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", borderRadius: 14, paddingVertical: 16, marginTop: 8 },
  donateBtnText: { fontFamily: "Poppins_600SemiBold", fontSize: 18, color: "#fff" },

  checkCircle: {
    width: 90,
    height: 90,
    borderRadius: 45,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },

  receiptContainer: {
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: 60,
    paddingBottom: 40,
  },
  receiptTitle: { fontFamily: "Poppins_700Bold", fontSize: 24, textAlign: "center" },
  receiptSubtitle: { fontFamily: "Poppins_400Regular", fontSize: 15, textAlign: "center", marginTop: 4, marginBottom: 24 },

  receiptCard: { borderRadius: 16, padding: 20, width: "100%", marginBottom: 24 },
  receiptHeader: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16 },
  gbBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  gbBadgeText: { fontFamily: "Poppins_700Bold", fontSize: 14, color: "#fff" },
  receiptBrand: { fontFamily: "Poppins_700Bold", fontSize: 16 },
  receiptLabel: { fontFamily: "Poppins_400Regular", fontSize: 11, letterSpacing: 1 },
  receiptDivider: { height: 1, marginVertical: 12 },
  receiptRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 6 },
  receiptRowLabel: { fontFamily: "Poppins_400Regular", fontSize: 14, flex: 1 },
  receiptRowValue: { fontFamily: "Poppins_600SemiBold", fontSize: 14 },
  receiptTotalLabel: { fontFamily: "Poppins_700Bold", fontSize: 15 },
  receiptTotalValue: { fontFamily: "Poppins_700Bold", fontSize: 20 },

  receiptActions: { flexDirection: "row", gap: 12, width: "100%", marginBottom: 16 },
  actionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 12,
    paddingVertical: 14,
  },
  actionBtnText: { fontFamily: "Poppins_600SemiBold", fontSize: 15, color: "#fff" },
  actionBtnOutline: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 12,
    paddingVertical: 14,
    borderWidth: 2,
  },
  actionBtnOutlineText: { fontFamily: "Poppins_600SemiBold", fontSize: 15 },

  doneBtn: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    paddingVertical: 16,
  },
  doneBtnText: { fontFamily: "Poppins_600SemiBold", fontSize: 18, color: "#fff" },
});
