import React, { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, ActivityIndicator, Pressable, Animated } from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColors } from "@/context/ThemeContext";
import AppHeader from "@/components/AppHeader";
import Confetti from "@/components/Confetti";
import { getApiUrl } from "@/lib/query-client";

type Status = "loading" | "success" | "failed";

export default function CheckoutResultScreen() {
  const { session_id } = useLocalSearchParams<{ session_id?: string }>();
  const c = useThemeColors();
  const [status, setStatus] = useState<Status>("loading");
  const [amount, setAmount] = useState<number | null>(null);
  const [currency, setCurrency] = useState<string>("usd");
  const [errorMsg, setErrorMsg] = useState<string>("");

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

  if (isSuccess) {
    return (
      <View style={[styles.container, { backgroundColor: c.background }]}>
        <Confetti />
        <View style={styles.centerContent}>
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
            }}
          >
            <Text style={[styles.title, { color: c.text }]}>Donation Complete</Text>
            <Text style={[styles.message, { color: c.textMuted }]}>
              Thank you for your generosity. Your donation has been processed successfully.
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
              <Text style={styles.primaryText}>Done</Text>
            </Pressable>
          </Animated.View>
        </View>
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
  amount: {
    fontFamily: "Poppins_700Bold",
    fontSize: 28,
    marginTop: 4,
  },
  primaryBtn: {
    marginTop: 16,
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 48,
    width: "100%",
    alignItems: "center",
  },
  primaryText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 18,
    color: "#FFFFFF",
  },
});
