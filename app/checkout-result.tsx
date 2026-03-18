import React, { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, ActivityIndicator, Pressable, Animated, Platform, Share, Alert, ScrollView } from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColors } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import AppHeader from "@/components/AppHeader";
import Confetti from "@/components/Confetti";
import { getApiUrl } from "@/lib/query-client";
import * as Print from "expo-print";
import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";

type Status = "loading" | "success" | "failed";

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
  amount: number;
  currency: string;
}) {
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
  <div class="check">&#10003;</div>
  <h1>Donation Complete</h1>
  <p class="sub">Thank you for your generosity</p>
</div>
<div class="card">
  <div class="brand-row">
    <div class="badge">GB</div>
    <div><div class="brand-name">GiveBlack</div><div class="brand-label">Donation Receipt</div></div>
  </div>
  <div class="divider"></div>
  <div class="row"><span class="label">Donor</span><span class="val">${params.donorName}</span></div>
  <div class="row"><span class="label">Organization</span><span class="val">${params.orgName}</span></div>
  <div class="row"><span class="label">Date</span><span class="val">${params.dateStr}</span></div>
  <div class="row"><span class="label">Reference</span><span class="val">${params.reference}</span></div>
  <div class="divider"></div>
  <div class="row total"><span class="label" style="font-weight:700">Total</span><span class="val">${params.amount.toLocaleString(undefined, { style: "currency", currency: params.currency.toUpperCase() })}</span></div>
</div>
</body></html>`;
}

export default function CheckoutResultScreen() {
  const { session_id } = useLocalSearchParams<{ session_id?: string }>();
  const c = useThemeColors();
  const { user } = useAuth();
  const [status, setStatus] = useState<Status>("loading");
  const [amount, setAmount] = useState<number | null>(null);
  const [currency, setCurrency] = useState<string>("usd");
  const [orgName, setOrgName] = useState<string>("Organization");
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [donationRef] = useState(generateReference());

  const checkmarkScale = useRef(new Animated.Value(0)).current;
  const checkmarkOpacity = useRef(new Animated.Value(0)).current;
  const contentSlide = useRef(new Animated.Value(30)).current;
  const contentOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    async function loadStatus() {
      if (!session_id) {
        setStatus("failed");
        setErrorMsg("Missing payment session. If you completed payment, it may take a moment to appear.");
        return;
      }
      try {
        const base = getApiUrl().replace(/\/$/, "");
        const res = await fetch(`${base}/api/payments/checkout-status?session_id=${encodeURIComponent(String(session_id))}`);
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Could not verify payment status");
        }
        const data = await res.json();
        const paid =
          data.paymentStatus === "paid" ||
          data.donation?.status === "succeeded";
        setAmount(typeof data.amountTotal === "number" ? data.amountTotal : data.donation?.amount ?? null);
        setCurrency(data.currency || "usd");
        if (data.donation?.org_id) {
          try {
            const orgRes = await fetch(`${base}/api/organizations/${data.donation.org_id}`);
            if (orgRes.ok) {
              const orgData = await orgRes.json();
              if (orgData.name) setOrgName(orgData.name);
            }
          } catch {}
        }
        setStatus(paid ? "success" : "failed");
        if (!paid) {
          setErrorMsg("Your payment was not completed. You can safely try again.");
        }
      } catch (e: any) {
        setStatus("failed");
        setErrorMsg(e?.message || "Could not verify payment status. Please check your email receipt.");
      }
    }
    loadStatus();
  }, [session_id]);

  useEffect(() => {
    if (status === "success") {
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
  }, [status]);

  const today = new Date();
  const dateStr = today.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const donorName = user?.fullName || user?.email || "Donor";
  const displayAmount = amount != null
    ? amount.toLocaleString(undefined, { style: "currency", currency: currency.toUpperCase() })
    : "";

  async function handleDownloadReceipt() {
    try {
      const html = buildReceiptHtml({
        donorName,
        orgName,
        dateStr,
        reference: donationRef,
        amount: amount || 0,
        currency,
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
      const shareMessage = `I just donated ${displayAmount} to ${orgName} through GiveBlack! 🖤\n\nReference: ${donationRef}\n\nSupport Black education at giveblackapp.com`;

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

  if (status === "loading") {
    return (
      <View style={[styles.container, { backgroundColor: c.background }]}>
        <AppHeader showBack title="Checking payment" showSearch={false} />
        <View style={styles.centerContent}>
          <ActivityIndicator size="large" color={c.green} />
          <Text style={[styles.title, { color: c.text, marginTop: 16 }]}>Verifying your donation...</Text>
          <Text style={[styles.message, { color: c.textMuted }]}>
            This usually takes just a moment.
          </Text>
        </View>
      </View>
    );
  }

  if (status === "success") {
    return (
      <View style={[styles.container, { backgroundColor: c.background }]}>
        <Confetti />
        <ScrollView contentContainerStyle={styles.receiptContainer}>
          <Animated.View
            style={[
              styles.iconCircle,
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
            <Text style={[styles.title, { color: c.text }]}>Donation Complete</Text>
            <Text style={[styles.message, { color: c.textMuted }]}>
              Thank you for your generosity
            </Text>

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

              <View style={[styles.divider, { backgroundColor: c.border }]} />

              <View style={styles.row}>
                <Text style={[styles.rowLabel, { color: c.textMuted }]}>Donor</Text>
                <Text style={[styles.rowValue, { color: c.text }]}>{donorName}</Text>
              </View>
              <View style={styles.row}>
                <Text style={[styles.rowLabel, { color: c.textMuted }]}>Organization</Text>
                <Text style={[styles.rowValue, { color: c.text }]}>{orgName}</Text>
              </View>
              <View style={styles.row}>
                <Text style={[styles.rowLabel, { color: c.textMuted }]}>Date</Text>
                <Text style={[styles.rowValue, { color: c.text }]}>{dateStr}</Text>
              </View>
              <View style={styles.row}>
                <Text style={[styles.rowLabel, { color: c.textMuted }]}>Reference</Text>
                <Text style={[styles.rowValue, { color: c.text }]}>{donationRef}</Text>
              </View>

              <View style={[styles.divider, { backgroundColor: c.border }]} />

              {displayAmount ? (
                <View style={styles.row}>
                  <Text style={[styles.totalLabel, { color: c.text }]}>Total</Text>
                  <Text style={[styles.totalValue, { color: c.text }]}>{displayAmount}</Text>
                </View>
              ) : null}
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
              style={[styles.primaryBtn, { backgroundColor: c.green }]}
              onPress={() => router.back()}
            >
              <Text style={styles.primaryText}>Done</Text>
            </Pressable>
          </Animated.View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      <AppHeader showBack title="Donation status" showSearch={false} />
      <View style={styles.centerContent}>
        <View style={[styles.iconCircle, { borderColor: "#FF4444" }]}>
          <Ionicons name="close" size={42} color="#FF4444" />
        </View>
        <Text style={[styles.title, { color: c.text }]}>Payment Failed</Text>
        <Text style={[styles.message, { color: c.textMuted }]}>
          {errorMsg || "Your payment did not go through. You can safely try again from the campaign."}
        </Text>
        <Pressable
          style={[styles.primaryBtn, { backgroundColor: c.green }]}
          onPress={() => router.back()}
        >
          <Text style={styles.primaryText}>Try Again</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centerContent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    gap: 12,
  },
  iconCircle: {
    width: 90,
    height: 90,
    borderRadius: 45,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  title: {
    fontFamily: "Poppins_700Bold",
    fontSize: 24,
    textAlign: "center",
  },
  message: {
    fontFamily: "Poppins_400Regular",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
  },
  receiptContainer: {
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: 60,
    paddingBottom: 40,
  },
  receiptCard: {
    borderRadius: 16,
    padding: 20,
    width: "100%",
    marginTop: 24,
    marginBottom: 24,
  },
  receiptHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 16,
  },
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
  divider: { height: 1, marginVertical: 12 },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
  },
  rowLabel: { fontFamily: "Poppins_400Regular", fontSize: 14, flex: 1 },
  rowValue: { fontFamily: "Poppins_600SemiBold", fontSize: 14 },
  totalLabel: { fontFamily: "Poppins_700Bold", fontSize: 15 },
  totalValue: { fontFamily: "Poppins_700Bold", fontSize: 20 },
  receiptActions: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
    marginBottom: 16,
  },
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
  primaryBtn: {
    width: "100%",
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
  },
  primaryText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 18,
    color: "#FFFFFF",
  },
});
