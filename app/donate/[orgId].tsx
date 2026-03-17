import React, { useState } from "react";
import { View, Text, TextInput, StyleSheet, Pressable, Alert, ActivityIndicator, ScrollView, KeyboardAvoidingView, Platform } from "react-native";
import { useSafeInsets } from "@/lib/safe-area";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { useThemeColors } from "@/context/ThemeContext";
import { apiPost } from "@/lib/query-client";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import AppHeader from "@/components/AppHeader";

const PRESET_AMOUNTS = [10, 25, 50, 100, 250, 500];

type Step = "amount" | "processing" | "success" | "error";

export default function DonateScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const insets = useSafeInsets();
  const c = useThemeColors();
  const { organizations } = useApp();
  const { user, isAuthenticated, isGuest, session } = useAuth();
  const org = organizations.find((o) => o.id === orgId);

  const [amount, setAmount] = useState<string>("25");
  const [customAmount, setCustomAmount] = useState<string>("");
  const [selectedPreset, setSelectedPreset] = useState<number | null>(25);
  const [step, setStep] = useState<Step>("amount");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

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
    try {
      const token = session!.accessToken;
      const returnUrl = Linking.createURL("/checkout-result");

      const checkoutRes = await apiPost<{
        url?: string;
        sessionId?: string;
      }>(
        "/api/payments/donate-checkout",
        { orgId: org.id, amount: value, returnUrl },
        token
      );

      if (!checkoutRes.url) {
        throw new Error("Payment service unavailable. Please try again.");
      }

      const browserResult = await WebBrowser.openAuthSessionAsync(checkoutRes.url, returnUrl);
      if (browserResult.type === "cancel") {
        setStep("amount");
      } else {
        setStep("success");
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setErrorMsg(msg);
      setStep("error");
    } finally {
      setLoading(false);
    }
  }

  if (step === "success") {
    return (
      <View style={[styles.container, { backgroundColor: c.background }]}>
        <AppHeader showBack title="Donate" showSearch={false} />
        <View style={[styles.centerContent, { paddingTop: 40 }]}>
          <View style={[styles.successCircle, { borderColor: c.green }]}>
            <Ionicons name="checkmark" size={48} color={c.green} />
          </View>
          <Text style={[styles.successTitle, { color: c.text }]}>Donation Successful!</Text>
          <Text style={[styles.successMsg, { color: c.textMuted }]}>
            Thank you for donating ${amount} to {org.name}. Your payment has been processed.
          </Text>
          <Pressable style={[styles.donateBtn, { backgroundColor: c.green }]} onPress={() => router.back()}>
            <Text style={styles.donateBtnText}>Done</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (step === "error") {
    return (
      <View style={[styles.container, { backgroundColor: c.background }]}>
        <AppHeader showBack title="Donate" showSearch={false} />
        <View style={[styles.centerContent, { paddingTop: 40 }]}>
          <Ionicons name="close-circle-outline" size={64} color="#FF4444" />
          <Text style={[styles.successTitle, { color: c.text }]}>Payment Failed</Text>
          <Text style={[styles.successMsg, { color: c.textMuted }]}>{errorMsg}</Text>
          <Pressable style={[styles.donateBtn, { backgroundColor: c.green }]} onPress={() => setStep("amount")}>
            <Text style={styles.donateBtnText}>Try Again</Text>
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
          <Text style={[styles.successTitle, { color: c.text, marginTop: 16 }]}>Processing Payment...</Text>
          <Text style={[styles.successMsg, { color: c.textMuted }]}>Please wait while we process your donation.</Text>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
    <View style={[styles.container, { backgroundColor: c.background }]}>
      <AppHeader showBack title={`Donate to ${org.name}`} showSearch={false} />

      <ScrollView style={styles.content} contentContainerStyle={{ paddingBottom: 40 }} keyboardDismissMode="interactive">
        <View style={[styles.card, { backgroundColor: c.cardBg }]}>
          <Text style={[styles.label, { color: c.text }]}>Select Amount</Text>
          <View style={styles.presetGrid}>
            {PRESET_AMOUNTS.map((preset) => (
              <Pressable
                key={preset}
                style={[
                  styles.presetBtn,
                  { borderColor: c.border, backgroundColor: c.inputBg },
                  selectedPreset === preset && { borderColor: c.green, backgroundColor: c.green + "20" }
                ]}
                onPress={() => selectPreset(preset)}
              >
                <Text style={[styles.presetText, { color: c.text }, selectedPreset === preset && { color: c.green, fontFamily: "Poppins_600SemiBold" }]}>
                  ${preset}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={[styles.label, { color: c.text, marginTop: 16 }]}>Or enter custom amount</Text>
          <View style={[styles.inputWrap, { backgroundColor: c.inputBg, borderColor: c.border }]}>
            <Text style={[styles.currency, { color: c.textMuted }]}>$</Text>
            <TextInput
              style={[styles.input, { color: c.text }]}
              keyboardType="numeric"
              value={customAmount}
              onChangeText={handleCustomAmount}
              placeholder="Enter amount"
              placeholderTextColor={c.textMuted}
            />
          </View>
        </View>

        <View style={[styles.secureNote, { backgroundColor: c.green + "10", borderColor: c.green + "30" }]}>
          <Ionicons name="lock-closed" size={16} color={c.green} />
          <Text style={[styles.secureText, { color: c.green }]}>Secure payment powered by Stripe</Text>
        </View>

        <Pressable 
          style={[styles.donateBtn, { backgroundColor: c.green, opacity: loading ? 0.7 : 1 }]} 
          onPress={handleDonate} 
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Ionicons name="heart" size={20} color="#fff" style={{ marginRight: 8 }} />
              <Text style={styles.donateBtnText}>Donate ${amount || "0"}</Text>
            </>
          )}
        </Pressable>

        <Text style={[styles.disclaimer, { color: c.textMuted }]}>
          Your card details are handled securely by Stripe. GiveBlack never stores your payment information.
        </Text>
      </ScrollView>
    </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingBottom: 12 },
  backBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  title: { fontFamily: "Poppins_600SemiBold", fontSize: 16, flex: 1, textAlign: "center" },
  content: { flex: 1, padding: 20 },
  card: { borderRadius: 16, padding: 20, marginBottom: 16 },
  label: { fontFamily: "Poppins_600SemiBold", fontSize: 16, marginBottom: 12 },
  presetGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  presetBtn: { flex: 1, minWidth: "30%", borderRadius: 12, borderWidth: 2, paddingVertical: 14, alignItems: "center" },
  presetText: { fontFamily: "Poppins_500Medium", fontSize: 16 },
  inputWrap: { flexDirection: "row", alignItems: "center", borderRadius: 12, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 2 },
  currency: { fontFamily: "Poppins_600SemiBold", fontSize: 18, marginRight: 4 },
  input: { flex: 1, fontFamily: "Poppins_500Medium", fontSize: 18, paddingVertical: 12 },
  secureNote: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 8, borderWidth: 1, padding: 12, marginBottom: 16 },
  secureText: { fontFamily: "Poppins_500Medium", fontSize: 12 },
  donateBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", borderRadius: 14, paddingVertical: 16, marginTop: 8 },
  donateBtnText: { fontFamily: "Poppins_600SemiBold", fontSize: 18, color: "#fff" },
  centerContent: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, paddingHorizontal: 40 },
  centerText: { fontFamily: "Poppins_600SemiBold", fontSize: 18, textAlign: "center" },
  btn: { paddingVertical: 14, paddingHorizontal: 32, borderRadius: 12, alignItems: "center" },
  btnText: { fontFamily: "Poppins_600SemiBold", fontSize: 16, color: "#fff" },
  successCircle: { width: 80, height: 80, borderRadius: 40, borderWidth: 3, alignItems: "center", justifyContent: "center" },
  successTitle: { fontFamily: "Poppins_600SemiBold", fontSize: 22, textAlign: "center" },
  successMsg: { fontFamily: "Poppins_400Regular", fontSize: 15, textAlign: "center", lineHeight: 22 },
  disclaimer: { fontFamily: "Poppins_400Regular", fontSize: 12, textAlign: "center", marginTop: 16, lineHeight: 18 },
});
