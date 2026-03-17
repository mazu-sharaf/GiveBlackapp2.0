import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ActivityIndicator, Pressable } from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColors } from "@/context/ThemeContext";
import AppHeader from "@/components/AppHeader";
import { getApiUrl } from "@/lib/query-client";

type Status = "loading" | "success" | "failed";

export default function CheckoutResultScreen() {
  const { session_id } = useLocalSearchParams<{ session_id?: string }>();
  const c = useThemeColors();
  const [status, setStatus] = useState<Status>("loading");
  const [amount, setAmount] = useState<number | null>(null);
  const [currency, setCurrency] = useState<string>("usd");
  const [errorMsg, setErrorMsg] = useState<string>("");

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

  const isSuccess = status === "success";

  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      <AppHeader showBack title="Donation status" showSearch={false} />
      <View style={styles.centerContent}>
        <View
          style={[
            styles.iconCircle,
            { borderColor: isSuccess ? c.green : "#FF4444" },
          ]}
        >
          <Ionicons
            name={isSuccess ? "checkmark" : "close"}
            size={42}
            color={isSuccess ? c.green : "#FF4444"}
          />
        </View>
        <Text style={[styles.title, { color: c.text }]}>
          {isSuccess ? "Donation Successful" : "Payment Not Completed"}
        </Text>
        <Text style={[styles.message, { color: c.textMuted }]}>
          {isSuccess
            ? "Thank you for giving through GiveBlack. Your donation has been processed."
            : errorMsg || "Your payment did not go through. You can safely try again from the campaign."}
        </Text>
        {amount != null && (
          <Text style={[styles.amount, { color: c.text }]}>
            {(amount).toLocaleString(undefined, {
              style: "currency",
              currency: currency.toUpperCase(),
            })}
          </Text>
        )}
        <Pressable
          style={[styles.primaryBtn, { backgroundColor: c.green }]}
          onPress={() => router.back()}
        >
          <Text style={styles.primaryText}>
            {isSuccess ? "Back to campaign" : "Try again"}
          </Text>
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
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 20,
    textAlign: "center",
  },
  message: {
    fontFamily: "Poppins_400Regular",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
  },
  amount: {
    fontFamily: "Poppins_700Bold",
    fontSize: 22,
    marginTop: 4,
  },
  primaryBtn: {
    marginTop: 16,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 32,
  },
  primaryText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 16,
    color: "#FFFFFF",
  },
});

