import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  Switch,
  Platform,
  Linking,
  Share,
  TextInput,
  Alert,
  KeyboardAvoidingView,
} from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeInsets } from "@/lib/safe-area";
import { Ionicons } from "@expo/vector-icons";
import Colors from "@/constants/colors";
import { APP_VERSION } from "@/constants/version";
import { getApiUrl } from "@/lib/query-client";
import { useTheme, useThemeColors } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { useApp } from "@/context/AppContext";
import AppHeader from "@/components/AppHeader";


function SettingRow({
  icon,
  label,
  description,
  right,
  onPress,
}: {
  icon: string;
  label: string;
  description?: string;
  right?: React.ReactNode;
  onPress?: () => void;
}) {
  const c = useThemeColors();
  return (
    <Pressable style={styles.row} onPress={onPress} disabled={!onPress && !right}>
      <View style={[styles.rowIcon, { backgroundColor: c.background }]}>
        <Ionicons name={icon as any} size={18} color={c.text} />
      </View>
      <View style={styles.rowContent}>
        <Text style={[styles.rowLabel, { color: c.text }]}>{label}</Text>
        {description && <Text style={[styles.rowDesc, { color: c.textMuted }]}>{description}</Text>}
      </View>
      {right || (onPress && <Ionicons name="chevron-forward" size={16} color={c.textLight} />)}
    </Pressable>
  );
}

function InfoSection({ title, children }: { title: string; children: React.ReactNode }) {
  const c = useThemeColors();
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: c.text }]}>{title}</Text>
      <View style={[styles.sectionCard, { backgroundColor: c.cardBg }]}>{children}</View>
    </View>
  );
}

function NotificationsPage() {
  const c = useThemeColors();
  const [pushEnabled, setPushEnabled] = useState(true);
  const [emailEnabled, setEmailEnabled] = useState(true);
  const [donationAlerts, setDonationAlerts] = useState(true);
  const [newOrgs, setNewOrgs] = useState(false);
  const [weeklyDigest, setWeeklyDigest] = useState(true);
  const [impactUpdates, setImpactUpdates] = useState(true);

  return (
    <>
      <InfoSection title="Push Notifications">
        <SettingRow
          icon="notifications-outline"
          label="Enable Push Notifications"
          description="Receive alerts on your device"
          right={<Switch value={pushEnabled} onValueChange={setPushEnabled} trackColor={{ true: Colors.green }} />}
        />
        <View style={[styles.sep, { backgroundColor: c.border }]} />
        <SettingRow
          icon="heart-outline"
          label="Donation Confirmations"
          description="Get notified when your donation is processed"
          right={<Switch value={donationAlerts} onValueChange={setDonationAlerts} trackColor={{ true: Colors.green }} />}
        />
        <View style={[styles.sep, { backgroundColor: c.border }]} />
        <SettingRow
          icon="add-circle-outline"
          label="New Organizations"
          description="Alert when new charities are added"
          right={<Switch value={newOrgs} onValueChange={setNewOrgs} trackColor={{ true: Colors.green }} />}
        />
        <View style={[styles.sep, { backgroundColor: c.border }]} />
        <SettingRow
          icon="trending-up-outline"
          label="Impact Updates"
          description="See how your donations make a difference"
          right={<Switch value={impactUpdates} onValueChange={setImpactUpdates} trackColor={{ true: Colors.green }} />}
        />
      </InfoSection>
      <InfoSection title="Email Notifications">
        <SettingRow
          icon="mail-outline"
          label="Email Notifications"
          description="Receive updates via email"
          right={<Switch value={emailEnabled} onValueChange={setEmailEnabled} trackColor={{ true: Colors.green }} />}
        />
        <View style={[styles.sep, { backgroundColor: c.border }]} />
        <SettingRow
          icon="calendar-outline"
          label="Weekly Giving Digest"
          description="Summary of your weekly giving activity"
          right={<Switch value={weeklyDigest} onValueChange={setWeeklyDigest} trackColor={{ true: Colors.green }} />}
        />
      </InfoSection>
    </>
  );
}

function PrivacyPage() {
  const c = useThemeColors();
  const { user, session, logout, requestResetCode } = useAuth();
  const { userProfile, updateProfile, setPinHash } = useApp();
  const [profileVisible, setProfileVisible] = useState(true);
  const [showDonations, setShowDonations] = useState(false);
  const [analyticsEnabled, setAnalyticsEnabled] = useState(true);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricType, setBiometricType] = useState("Biometric");
  const [changePinMode, setChangePinMode] = useState(false);
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);

  React.useEffect(() => {
    checkBiometric();
  }, []);

  async function checkBiometric() {
    if (Platform.OS === "web") return;
    try {
      const LocalAuth = require("expo-local-authentication");
      const hasHw = await LocalAuth.hasHardwareAsync();
      const isEnrolled = await LocalAuth.isEnrolledAsync();
      setBiometricAvailable(hasHw && isEnrolled);
      const types = await LocalAuth.supportedAuthenticationTypesAsync();
      if (types.includes(LocalAuth.AuthenticationType.FACIAL_RECOGNITION)) {
        setBiometricType("Face ID");
      } else if (types.includes(LocalAuth.AuthenticationType.FINGERPRINT)) {
        setBiometricType("Fingerprint");
      }
    } catch (e) {
      setBiometricAvailable(false);
    }
  }

  async function handleBiometricToggle(value: boolean) {
    if (Platform.OS === "web") {
      Alert.alert("Not Available", "Biometric authentication is only available on mobile devices.");
      return;
    }
    if (value) {
      try {
        const LocalAuth = require("expo-local-authentication");
        const result = await LocalAuth.authenticateAsync({ promptMessage: "Verify your identity to enable biometric login" });
        if (result.success) {
          updateProfile({ biometricEnabled: true });
          Alert.alert("Enabled", `${biometricType} login has been enabled.`);
        }
      } catch (e) {
        Alert.alert("Error", "Biometric authentication failed.");
      }
    } else {
      updateProfile({ biometricEnabled: false });
    }
  }

  async function handleChangePassword() {
    if (user?.email) {
      const result = await requestResetCode(user.email);
      if (result.success) {
        Alert.alert("Email Sent", "A password reset code has been sent to your email address.");
      } else {
        Alert.alert("Error", result.error || "Failed to send reset code");
      }
    }
  }

  async function handleSavePin() {
    if (newPin.length !== 5) {
      Alert.alert("Error", "PIN must be 5 digits");
      return;
    }
    if (newPin !== confirmPin) {
      Alert.alert("Error", "PINs do not match");
      return;
    }
    await setPinHash(newPin);
    setChangePinMode(false);
    setNewPin("");
    setConfirmPin("");
    Alert.alert("Success", "Your PIN has been updated.");
  }

  async function handleDeleteAccount() {
    Alert.alert(
      "Delete Account",
      "Are you sure? This action cannot be undone. All your data including donation history, wallet balance, and saved cards will be permanently deleted.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setDeletingAccount(true);
            try {
              const apiBase = getApiUrl().replace(/\/$/, "");
              const headers: Record<string, string> = { "Content-Type": "application/json" };
              if (session?.accessToken) headers["Authorization"] = `Bearer ${session.accessToken}`;
              await fetch(`${apiBase}/api/auth/delete-account`, {
                method: "POST",
                headers,
              });
              await logout();
              Alert.alert("Account Deleted", "Your account and all associated data have been deleted.");
            } catch (e) {
              Alert.alert("Error", "Failed to delete account. Please contact support@giveblack.org");
            }
            setDeletingAccount(false);
          },
        },
      ]
    );
  }

  async function handleExportData() {
    if (!user?.id || !session?.accessToken) {
      Alert.alert("Error", "Please log in to export your data.");
      return;
    }
    try {
      const apiBase = getApiUrl().replace(/\/$/, "");
      const response = await fetch(`${apiBase}/api/auth/export-data/${user.id}`, {
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
      if (response.ok) {
        const data = await response.json();
        const txCount = data.transactions?.length || 0;
        const donCount = data.donations?.length || 0;
        const cardCount = data.savedCards?.length || 0;
        Alert.alert(
          "Data Export Ready",
          `Your data includes:\n- Profile information\n- ${txCount} transactions\n- ${donCount} donations\n- ${cardCount} saved cards\n- Wallet balance: $${data.wallet?.balance || 0}\n\nExported at: ${new Date(data.exportedAt).toLocaleString()}`
        );
      } else {
        Alert.alert("Error", "Failed to export data. Please try again or contact support@giveblack.org");
      }
    } catch (e) {
      Alert.alert("Error", "Failed to export data. Please try again or contact support@giveblack.org");
    }
  }

  return (
    <>
      <InfoSection title="Profile Privacy">
        <SettingRow
          icon="eye-outline"
          label="Profile Visibility"
          description="Allow other donors to see your profile"
          right={<Switch value={profileVisible} onValueChange={setProfileVisible} trackColor={{ true: Colors.green }} />}
        />
        <View style={[styles.sep, { backgroundColor: c.border }]} />
        <SettingRow
          icon="heart-outline"
          label="Show Donation History"
          description="Display your donations publicly"
          right={<Switch value={showDonations} onValueChange={setShowDonations} trackColor={{ true: Colors.green }} />}
        />
      </InfoSection>
      <InfoSection title="Security">
        <SettingRow
          icon="lock-closed-outline"
          label="Change Password"
          description="Send a password reset link to your email"
          onPress={handleChangePassword}
        />
        <View style={[styles.sep, { backgroundColor: c.border }]} />
        <SettingRow
          icon="finger-print-outline"
          label={`${biometricType} Login`}
          description={biometricAvailable
            ? `Use ${biometricType} to sign in and confirm payments`
            : Platform.OS === "web" ? "Available on mobile devices only" : "Not available on this device"
          }
          right={
            <Switch
              value={userProfile.biometricEnabled}
              onValueChange={handleBiometricToggle}
              trackColor={{ true: Colors.green }}
              disabled={!biometricAvailable && Platform.OS !== "web"}
            />
          }
        />
        <View style={[styles.sep, { backgroundColor: c.border }]} />
        <SettingRow
          icon="keypad-outline"
          label={userProfile.pinHash ? "Change PIN" : "Set Up PIN"}
          description={userProfile.pinHash ? "Update your 5-digit security PIN" : "Create a 5-digit PIN for payment confirmations"}
          onPress={() => setChangePinMode(!changePinMode)}
        />
        {changePinMode && (
          <View style={s2.pinSection}>
            <TextInput
              style={[s2.pinInput, { backgroundColor: c.inputBg, borderColor: c.border, color: c.text }]}
              placeholder="Enter new 5-digit PIN"
              placeholderTextColor={c.textMuted}
              value={newPin}
              onChangeText={(t) => setNewPin(t.replace(/[^0-9]/g, "").slice(0, 5))}
              keyboardType="number-pad"
              maxLength={5}
              secureTextEntry
            />
            <TextInput
              style={[s2.pinInput, { backgroundColor: c.inputBg, borderColor: c.border, color: c.text }]}
              placeholder="Confirm PIN"
              placeholderTextColor={c.textMuted}
              value={confirmPin}
              onChangeText={(t) => setConfirmPin(t.replace(/[^0-9]/g, "").slice(0, 5))}
              keyboardType="number-pad"
              maxLength={5}
              secureTextEntry
            />
            <Pressable style={s2.pinSaveBtn} onPress={handleSavePin}>
              <Text style={s2.pinSaveBtnText}>Save PIN</Text>
            </Pressable>
          </View>
        )}
      </InfoSection>
      <InfoSection title="Data">
        <SettingRow
          icon="analytics-outline"
          label="Analytics & Usage Data"
          description="Help us improve with anonymous usage data"
          right={<Switch value={analyticsEnabled} onValueChange={setAnalyticsEnabled} trackColor={{ true: Colors.green }} />}
        />
        <View style={[styles.sep, { backgroundColor: c.border }]} />
        <SettingRow
          icon="download-outline"
          label="Download My Data"
          description="Export a copy of all your personal data (GDPR/CCPA)"
          onPress={handleExportData}
        />
        <View style={[styles.sep, { backgroundColor: c.border }]} />
        <SettingRow
          icon="trash-outline"
          label="Delete Account"
          description="Permanently delete your account and all data"
          onPress={handleDeleteAccount}
        />
      </InfoSection>
    </>
  );
}

function HelpPage() {
  const c = useThemeColors();
  return (
    <>
      <InfoSection title="Get Help">
        <SettingRow
          icon="chatbubble-ellipses-outline"
          label="Contact Support"
          description="Email us at support@giveblack.org"
          onPress={() => Linking.openURL("mailto:support@giveblack.org")}
        />
        <View style={[styles.sep, { backgroundColor: c.border }]} />
        <SettingRow
          icon="call-outline"
          label="Call Us"
          description="(832) 555-0199 · Mon-Fri 9AM-5PM CST"
          onPress={() => Linking.openURL("tel:8325550199")}
        />
      </InfoSection>
      <InfoSection title="Frequently Asked Questions">
        <FAQItem
          question="How do I make a donation?"
          answer="Navigate to the Give tab, browse organizations by category, select an organization, choose your donation amount, and confirm. Your donation is processed securely."
        />
        <View style={[styles.sep, { backgroundColor: c.border }]} />
        <FAQItem
          question="Is my donation tax-deductible?"
          answer="All organizations on GiveBlack are verified 501(c)(3) nonprofits. You will receive a donation receipt via email that can be used for tax purposes."
        />
        <View style={[styles.sep, { backgroundColor: c.border }]} />
        <FAQItem
          question="How do I track my donations?"
          answer="Visit your Profile tab to see your complete donation history, including amounts, dates, and the organizations you've supported."
        />
        <View style={[styles.sep, { backgroundColor: c.border }]} />
        <FAQItem
          question="Can I set up recurring donations?"
          answer="Recurring donations will be available in a future update. Currently, all donations are one-time gifts."
        />
        <View style={[styles.sep, { backgroundColor: c.border }]} />
        <FAQItem
          question="How are charities verified?"
          answer="Every charity undergoes a thorough vetting process. Our team verifies their 501(c)(3) status, bank information, and organizational mission before they appear on the platform."
        />
        <View style={[styles.sep, { backgroundColor: c.border }]} />
        <FAQItem
          question="How do I get a refund?"
          answer="Please contact support at support@giveblack.org within 48 hours of your donation. Refunds are processed on a case-by-case basis."
        />
      </InfoSection>
      <InfoSection title="Resources">
        <SettingRow
          icon="book-outline"
          label="About GiveBlack"
          description="Learn more about our mission"
          onPress={() => Alert.alert("About GiveBlack", "GiveBlack is the world's go-to app for Black Philanthropy. We connect donors with verified Black-led and Black-serving organizations to make giving easy, transparent, and impactful.\n\nCreated for us, by us.\n\nVersion " + APP_VERSION)}
        />
        <View style={[styles.sep, { backgroundColor: c.border }]} />
        <SettingRow
          icon="people-outline"
          label="Community Guidelines"
          description="Our standards for the GiveBlack community"
          onPress={() => Alert.alert("Community Guidelines", "1. Be respectful and supportive\n2. Only share accurate information\n3. Protect your personal data\n4. Report any suspicious activity\n5. Celebrate and uplift our community")}
        />
      </InfoSection>
    </>
  );
}

function FAQItem({ question, answer }: { question: string; answer: string }) {
  const [expanded, setExpanded] = useState(false);
  const c = useThemeColors();
  return (
    <Pressable style={styles.faqRow} onPress={() => setExpanded(!expanded)}>
      <View style={styles.faqHeader}>
        <Text style={[styles.faqQuestion, { color: c.text }]}>{question}</Text>
        <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={16} color={c.textLight} />
      </View>
      {expanded && <Text style={[styles.faqAnswer, { color: c.textMuted }]}>{answer}</Text>}
    </Pressable>
  );
}

function TermsPage() {
  const c = useThemeColors();
  return (
    <>
      <InfoSection title="Terms of Service">
        <View style={styles.legalContent}>
          <Text style={[styles.legalDate, { color: c.textLight }]}>Last Updated: February 1, 2026</Text>
          <Text style={[styles.legalHeading, { color: c.text }]}>1. Acceptance of Terms</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            By accessing or using the GiveBlack application ("App"), you agree to be bound by these Terms of Service. If you do not agree to these terms, please do not use the App.
          </Text>
          <Text style={[styles.legalHeading, { color: c.text }]}>2. Description of Service</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            GiveBlack is a mobile platform that connects donors with verified Black-led and Black-serving nonprofit organizations. The App facilitates charitable donations and provides information about eligible organizations.
          </Text>
          <Text style={[styles.legalHeading, { color: c.text }]}>3. User Accounts</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            You are responsible for maintaining the confidentiality of your account credentials. You agree to provide accurate, current, and complete information during registration and to update such information to keep it accurate.
          </Text>
          <Text style={[styles.legalHeading, { color: c.text }]}>4. Donations</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            All donations made through GiveBlack are voluntary and non-refundable unless otherwise stated. Donations are directed to the selected organization after processing. GiveBlack does not charge donors any platform fees.
          </Text>
          <Text style={[styles.legalHeading, { color: c.text }]}>5. Organization Verification</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            GiveBlack verifies that listed organizations are registered 501(c)(3) nonprofits. However, GiveBlack does not guarantee the actions or outcomes of any organization and is not responsible for how donations are utilized.
          </Text>
          <Text style={[styles.legalHeading, { color: c.text }]}>6. Privacy</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            Your use of the App is also governed by our Privacy Policy. We collect and use your information as described therein. We do not sell your personal data to third parties.
          </Text>
          <Text style={[styles.legalHeading, { color: c.text }]}>7. Intellectual Property</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            All content, trademarks, and intellectual property within the App are owned by GiveBlack or its licensors. You may not reproduce, distribute, or create derivative works without prior written consent.
          </Text>
          <Text style={[styles.legalHeading, { color: c.text }]}>8. Limitation of Liability</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            GiveBlack shall not be liable for any indirect, incidental, special, or consequential damages arising from your use of the App. Our total liability shall not exceed the amount of your most recent donation.
          </Text>
          <Text style={[styles.legalHeading, { color: c.text }]}>9. Termination</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            We reserve the right to suspend or terminate your account at any time for violation of these Terms. You may delete your account at any time through the Privacy & Security settings.
          </Text>
          <Text style={[styles.legalHeading, { color: c.text }]}>10. Contact</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            For questions about these Terms, contact us at support@giveblack.org or call (832) 555-0199.
          </Text>
        </View>
      </InfoSection>
    </>
  );
}

function PrivacyPolicyPage() {
  const c = useThemeColors();
  return (
    <>
      <InfoSection title="Privacy Policy">
        <View style={styles.legalContent}>
          <Text style={[styles.legalDate, { color: c.textLight }]}>Last Updated: February 1, 2026</Text>

          <Text style={[styles.legalText, { color: c.textMuted }]}>
            GiveBlack ("we," "our," or "us") is committed to protecting the privacy of our users. This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you use the GiveBlack mobile application and related services (collectively, the "App"). Please read this policy carefully. By using the App, you consent to the practices described herein.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>1. Information We Collect</Text>

          <Text style={[styles.legalSubheading, { color: c.text }]}>a. Information You Provide</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            When you create an account, we collect your full name, email address, zip code, and password. If you register as a charity or nonprofit organization, we also collect your organization name, category, description, website URL, and banking information (routing number, account number, bank name) for the purpose of processing donation disbursements.
          </Text>

          <Text style={[styles.legalSubheading, { color: c.text }]}>b. Donation Information</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            When you make a donation, we collect transaction details including the donation amount, selected organization, date and time, and payment method. Tax receipts are generated and stored for your records.
          </Text>

          <Text style={[styles.legalSubheading, { color: c.text }]}>c. Automatically Collected Information</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            We automatically collect certain device and usage information, including device type, operating system, unique device identifiers, IP address, browser type, app usage patterns, and crash reports. This information helps us improve the App experience and diagnose technical issues.
          </Text>

          <Text style={[styles.legalSubheading, { color: c.text }]}>d. Location Information</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            With your consent, we may collect approximate location information based on your zip code to show you locally relevant organizations and causes. We do not track your precise GPS location.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>2. How We Use Your Information</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            We use the information we collect for the following purposes:{"\n\n"}
            - To create and manage your account{"\n"}
            - To process and facilitate charitable donations{"\n"}
            - To verify and onboard nonprofit organizations{"\n"}
            - To generate tax receipts and donation summaries{"\n"}
            - To send transaction confirmations and impact updates{"\n"}
            - To provide customer support and respond to inquiries{"\n"}
            - To personalize your experience and recommend organizations{"\n"}
            - To improve, maintain, and optimize the App{"\n"}
            - To detect and prevent fraud, abuse, or unauthorized access{"\n"}
            - To comply with legal obligations and enforce our Terms of Service
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>3. Information Sharing and Disclosure</Text>

          <Text style={[styles.legalSubheading, { color: c.text }]}>a. We Do Not Sell Your Data</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            GiveBlack does not sell, rent, or trade your personal information to third parties for marketing purposes. Your trust is fundamental to our mission.
          </Text>

          <Text style={[styles.legalSubheading, { color: c.text }]}>b. Organizations You Support</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            When you make a donation, the receiving organization may receive your name and email address so they can acknowledge your contribution and provide impact updates. You can opt out of this sharing in your Privacy & Security settings.
          </Text>

          <Text style={[styles.legalSubheading, { color: c.text }]}>c. Service Providers</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            We share information with trusted third-party service providers who assist us in operating the App:{"\n\n"}
            - Stripe: Payment processing (PCI DSS Level 1 compliant). Card details are tokenized by Stripe and never stored on our servers.{"\n"}
            - PostgreSQL: Database services. Your data is encrypted at rest and in transit.{"\n"}
            - Expo: Push notification delivery. Your device token is used solely for notification delivery.{"\n\n"}
            These providers are contractually obligated to protect your information and use it only for the services they provide to us.
          </Text>

          <Text style={[styles.legalSubheading, { color: c.text }]}>d. Legal Requirements</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            We may disclose your information if required by law, regulation, legal process, or governmental request, or when we believe disclosure is necessary to protect our rights, your safety, or the safety of others.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>4. Data Security</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            We implement industry-standard security measures to protect your personal information from unauthorized access, alteration, disclosure, or destruction. This includes encryption of data in transit (TLS/SSL) and at rest, secure payment processing through PCI-compliant providers, regular security audits, and access controls limiting employee access to personal data on a need-to-know basis. While we strive to protect your information, no method of electronic transmission or storage is 100% secure, and we cannot guarantee absolute security.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>5. Data Retention</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            We retain your personal information for as long as your account is active or as needed to provide services, comply with legal obligations, resolve disputes, and enforce our agreements. Donation records are retained for a minimum of seven (7) years for tax compliance purposes. If you delete your account, we will remove your personal information within 30 days, except where retention is required by law.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>6. Your Rights and Choices</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            You have the following rights regarding your personal information:{"\n\n"}
            - Access: Request a copy of the personal data we hold about you{"\n"}
            - Correction: Update or correct inaccurate personal information{"\n"}
            - Deletion: Request deletion of your personal data, subject to legal retention requirements{"\n"}
            - Portability: Request your data in a portable, machine-readable format{"\n"}
            - Opt-out: Unsubscribe from marketing communications at any time{"\n"}
            - Restrict Processing: Request that we limit how we use your data{"\n\n"}
            To exercise any of these rights, visit your Privacy & Security settings in the App or contact us at support@giveblack.org.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>7. Children's Privacy</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            GiveBlack is not intended for use by individuals under the age of 13. We do not knowingly collect personal information from children under 13. If we learn that we have collected information from a child under 13, we will promptly delete it. If you believe a child has provided us with personal information, please contact us immediately.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>8. Third-Party Links</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            The App may contain links to third-party websites, including the websites of nonprofit organizations. We are not responsible for the privacy practices or content of these external sites. We encourage you to review the privacy policies of any third-party services you access through the App.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>9. Push Notifications</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            With your consent, we may send push notifications to inform you about donation confirmations, impact updates, new organizations, and other relevant information. You can manage your notification preferences in the App settings or through your device settings at any time.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>10. Changes to This Privacy Policy</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            We may update this Privacy Policy from time to time. We will notify you of any material changes by posting the updated policy in the App and updating the "Last Updated" date. Your continued use of the App after changes are posted constitutes your acceptance of the revised policy. We encourage you to review this policy periodically.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>11. Contact Us</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            If you have questions, concerns, or requests regarding this Privacy Policy or our data practices, please contact us:{"\n\n"}
            GiveBlack Support{"\n"}
            Email: support@giveblack.org{"\n"}
            Phone: (832) 555-0199{"\n\n"}
            We will respond to your inquiry within 30 business days.
          </Text>
        </View>
      </InfoSection>
    </>
  );
}

function TermsOfServicePage() {
  const c = useThemeColors();
  return (
    <>
      <InfoSection title="Terms of Service">
        <View style={styles.legalContent}>
          <Text style={[styles.legalDate, { color: c.textLight }]}>Last Updated: February 1, 2026</Text>

          <Text style={[styles.legalText, { color: c.textMuted }]}>
            Welcome to GiveBlack. These Terms of Service ("Terms") govern your access to and use of the GiveBlack mobile application and related services (collectively, the "App"). By creating an account or using the App, you agree to be bound by these Terms. If you do not agree, please do not use the App.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>1. Eligibility</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            You must be at least 18 years old (or the age of majority in your jurisdiction) to create an account and use the App. By using the App, you represent and warrant that you meet these eligibility requirements and have the legal capacity to enter into these Terms.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>2. Description of Service</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            GiveBlack is a mobile platform dedicated to Black philanthropy. The App connects donors with verified Black-led and Black-serving nonprofit organizations, facilitates charitable donations, and provides tools for organizations to manage their fundraising efforts. GiveBlack acts as a technology intermediary and is not itself a charity, financial institution, or payment processor.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>3. User Accounts</Text>

          <Text style={[styles.legalSubheading, { color: c.text }]}>a. Registration</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            To use certain features of the App, you must create an account by providing accurate, current, and complete information. You may register as a Donor or as an Organization. Organization accounts are subject to an additional verification and approval process.
          </Text>

          <Text style={[styles.legalSubheading, { color: c.text }]}>b. Account Security</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            You are responsible for maintaining the confidentiality of your account credentials and for all activities that occur under your account. You agree to notify us immediately of any unauthorized use of your account. GiveBlack is not liable for any loss or damage resulting from unauthorized access to your account.
          </Text>

          <Text style={[styles.legalSubheading, { color: c.text }]}>c. Account Accuracy</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            You agree to keep your account information accurate and up to date. Providing false or misleading information may result in suspension or termination of your account.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>4. Donations</Text>

          <Text style={[styles.legalSubheading, { color: c.text }]}>a. Voluntary Contributions</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            All donations made through GiveBlack are voluntary charitable contributions. By making a donation, you authorize us to process the payment and direct the funds to the selected organization.
          </Text>

          <Text style={[styles.legalSubheading, { color: c.text }]}>b. No Refunds</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            Donations are generally non-refundable once processed. In exceptional circumstances (such as duplicate charges or processing errors), you may request a refund by contacting support@giveblack.org within 14 days of the transaction.
          </Text>

          <Text style={[styles.legalSubheading, { color: c.text }]}>c. Platform Fees and Payment Processing</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            GiveBlack does not charge donors any platform fees. 100% of your donation amount is directed to the selected organization's bank account via secure direct transfer. Payments are processed by Stripe, a PCI DSS Level 1 compliant payment processor. Your card details are tokenized by Stripe and never stored on GiveBlack servers. Standard payment processing fees charged by Stripe may apply and are borne by the receiving organization.
          </Text>

          <Text style={[styles.legalSubheading, { color: c.text }]}>d. Tax Receipts</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            GiveBlack provides donation receipts for your records. However, GiveBlack does not provide tax advice. Consult a qualified tax professional to determine the tax deductibility of your donations. The receiving organization is responsible for providing any required tax documentation (such as IRS Form 990).
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>5. Organization Verification</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            GiveBlack conducts a verification process for organizations that wish to receive donations through the App. We verify that organizations are registered 501(c)(3) nonprofits or equivalent entities. However, GiveBlack does not guarantee the actions, financial management, or outcomes of any listed organization. Donors are encouraged to conduct their own research before making contributions.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>6. Organization Responsibilities</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            Organizations listed on GiveBlack agree to:{"\n\n"}
            - Maintain their tax-exempt status and provide documentation upon request{"\n"}
            - Use donated funds in accordance with their stated mission and applicable laws{"\n"}
            - Provide accurate and truthful information about their organization{"\n"}
            - Respond to donor inquiries in a timely manner{"\n"}
            - Comply with all applicable local, state, and federal regulations{"\n"}
            - Notify GiveBlack of any material changes to their status or operations
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>7. Prohibited Conduct</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            You agree not to:{"\n\n"}
            - Use the App for any unlawful purpose or in violation of any applicable laws{"\n"}
            - Impersonate any person or entity or misrepresent your affiliation{"\n"}
            - Submit false, misleading, or fraudulent information{"\n"}
            - Attempt to gain unauthorized access to other users' accounts or our systems{"\n"}
            - Interfere with or disrupt the App or its underlying infrastructure{"\n"}
            - Use automated tools, bots, or scrapers to access the App{"\n"}
            - Engage in any activity that could harm GiveBlack, its users, or listed organizations{"\n"}
            - Use the App to launder money or finance illegal activities
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>8. Intellectual Property</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            All content, trademarks, logos, service marks, trade names, and other intellectual property displayed in the App are the property of GiveBlack or its licensors. You may not copy, reproduce, distribute, modify, create derivative works of, publicly display, or otherwise use any content from the App without prior written consent from GiveBlack.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>9. User Content</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            If you submit any content to the App (such as organization descriptions, images, or reviews), you grant GiveBlack a non-exclusive, worldwide, royalty-free license to use, reproduce, modify, and display such content in connection with the App and our marketing efforts. You represent that you have the right to grant this license and that your content does not infringe any third-party rights.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>10. Disclaimer of Warranties</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            THE APP IS PROVIDED "AS IS" AND "AS AVAILABLE" WITHOUT WARRANTIES OF ANY KIND, WHETHER EXPRESS, IMPLIED, OR STATUTORY. GIVEBLACK DISCLAIMS ALL WARRANTIES, INCLUDING BUT NOT LIMITED TO, IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, AND NON-INFRINGEMENT. WE DO NOT WARRANT THAT THE APP WILL BE UNINTERRUPTED, SECURE, OR ERROR-FREE.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>11. Limitation of Liability</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            TO THE MAXIMUM EXTENT PERMITTED BY LAW, GIVEBLACK AND ITS OFFICERS, DIRECTORS, EMPLOYEES, AND AGENTS SHALL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, INCLUDING BUT NOT LIMITED TO LOSS OF PROFITS, DATA, USE, OR GOODWILL, ARISING FROM OR RELATED TO YOUR USE OF THE APP, REGARDLESS OF THE THEORY OF LIABILITY. OUR TOTAL LIABILITY SHALL NOT EXCEED THE GREATER OF $100 OR THE AMOUNT OF YOUR MOST RECENT DONATION THROUGH THE APP.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>12. Indemnification</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            You agree to indemnify, defend, and hold harmless GiveBlack and its affiliates, officers, directors, employees, and agents from and against any claims, liabilities, damages, losses, and expenses (including reasonable attorneys' fees) arising from your use of the App, your violation of these Terms, or your violation of any third-party rights.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>13. Modifications to Terms</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            We reserve the right to modify these Terms at any time. We will provide notice of material changes by posting the updated Terms in the App and updating the "Last Updated" date. Your continued use of the App after changes are posted constitutes acceptance of the revised Terms. If you do not agree to the updated Terms, you must stop using the App.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>14. Termination</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            We reserve the right to suspend or terminate your account at any time, with or without cause, and with or without notice, for conduct that we determine violates these Terms or is harmful to other users, organizations, GiveBlack, or third parties. You may delete your account at any time through the Privacy & Security settings. Upon termination, your right to use the App ceases immediately.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>15. Governing Law</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            These Terms shall be governed by and construed in accordance with the laws of the State of Texas, without regard to its conflict of law provisions. Any legal action or proceeding arising from these Terms shall be brought exclusively in the state or federal courts located in Harris County, Texas.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>16. Dispute Resolution</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            Any dispute arising from or relating to these Terms or the App shall first be attempted to be resolved through good-faith negotiation. If the dispute cannot be resolved informally within 30 days, either party may initiate binding arbitration administered by the American Arbitration Association in Houston, Texas.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>17. Severability</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            If any provision of these Terms is found to be unenforceable or invalid, that provision shall be limited or eliminated to the minimum extent necessary, and the remaining provisions shall remain in full force and effect.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>18. Entire Agreement</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            These Terms, together with our Privacy Policy, constitute the entire agreement between you and GiveBlack regarding the use of the App and supersede all prior agreements, understandings, and communications.
          </Text>

          <Text style={[styles.legalHeading, { color: c.text }]}>19. Contact</Text>
          <Text style={[styles.legalText, { color: c.textMuted }]}>
            For questions about these Terms of Service, please contact us:{"\n\n"}
            GiveBlack Support{"\n"}
            Email: support@giveblack.org{"\n"}
            Phone: (832) 555-0199{"\n\n"}
            We are here to help and will respond within 30 business days.
          </Text>
        </View>
      </InfoSection>
    </>
  );
}

function SharePage() {
  const c = useThemeColors();
  const handleShare = async () => {
    try {
      await Share.share({
        message: "Join me on GiveBlack — the world's go-to app for Black Philanthropy! Download now and make a difference. https://giveblack.org",
        title: "Share GiveBlack",
      });
    } catch (e) {}
  };

  return (
    <>
      <View style={styles.shareHero}>
        <View style={[styles.shareIconWrap, { backgroundColor: c.gold + "18" }]}>
          <Ionicons name="heart" size={48} color={c.gold} />
        </View>
        <Text style={[styles.shareTitle, { color: c.text }]}>Spread the Word</Text>
        <Text style={[styles.shareSubtitle, { color: c.textMuted }]}>
          Help grow the GiveBlack community by sharing with friends and family. Together, we can make a bigger impact.
        </Text>
      </View>
      <InfoSection title="Share Options">
        <SettingRow
          icon="share-social-outline"
          label="Share via..."
          description="Share GiveBlack using your preferred app"
          onPress={handleShare}
        />
        <View style={[styles.sep, { backgroundColor: c.border }]} />
        <SettingRow
          icon="copy-outline"
          label="Copy Link"
          description="Copy the download link to clipboard"
          onPress={async () => {
            try {
              if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.clipboard) {
                await navigator.clipboard.writeText("https://giveblack.org");
              }
              Alert.alert("Link Copied", "The GiveBlack download link has been copied to your clipboard.");
            } catch { Alert.alert("Link Copied", "https://giveblack.org"); }
          }}
        />
        <View style={[styles.sep, { backgroundColor: c.border }]} />
        <SettingRow
          icon="mail-outline"
          label="Invite via Email"
          description="Send an email invitation"
          onPress={() => Linking.openURL("mailto:?subject=Join%20GiveBlack&body=Join%20me%20on%20GiveBlack%20%E2%80%94%20the%20world%27s%20go-to%20app%20for%20Black%20Philanthropy!%20Download%20now%20at%20https%3A%2F%2Fgiveblack.org")}
        />
      </InfoSection>
      <InfoSection title="Impact So Far">
        <View style={styles.impactGrid}>
          <View style={[styles.impactItem, { backgroundColor: c.background }]}>
            <Text style={[styles.impactValue, { color: c.green }]}>10,000+</Text>
            <Text style={[styles.impactLabel, { color: c.textMuted }]}>Active Donors</Text>
          </View>
          <View style={[styles.impactItem, { backgroundColor: c.background }]}>
            <Text style={[styles.impactValue, { color: c.green }]}>500+</Text>
            <Text style={[styles.impactLabel, { color: c.textMuted }]}>Organizations</Text>
          </View>
          <View style={[styles.impactItem, { backgroundColor: c.background }]}>
            <Text style={[styles.impactValue, { color: c.green }]}>$2M+</Text>
            <Text style={[styles.impactLabel, { color: c.textMuted }]}>Raised</Text>
          </View>
        </View>
      </InfoSection>
    </>
  );
}

function EditProfilePage() {
  const c = useThemeColors();
  const { userProfile, updateProfile } = useApp();
  const { avatarUrl, session } = useAuth();
  const [fullName, setFullName] = useState(String(userProfile.fullName ?? ""));
  const [nickname, setNickname] = useState(String(userProfile.nickname ?? ""));
  const [phone, setPhone] = useState(String(userProfile.phone ?? ""));
  const [avatarInput, setAvatarInput] = useState<string>(avatarUrl || "");
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    if (!fullName.trim()) {
      Alert.alert("Error", "Name is required");
      return;
    }
    updateProfile({ fullName: fullName.trim(), nickname: nickname.trim(), phone: phone.trim() });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    Alert.alert("Profile Updated", "Your profile has been updated successfully.");
  };

  const initials = fullName
    ? fullName
        .split(" ")
        .map((w) => w[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : "U";

  return (
    <>
      <View style={s2.avatarSection}>
        <View style={s2.avatarCircle}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={s2.avatarImage} cachePolicy="memory-disk" transition={200} />
          ) : (
            <Text style={s2.avatarText}>{initials || "U"}</Text>
          )}
          <View style={s2.cameraOverlay}>
            <Ionicons name="camera" size={14} color="#FFFFFF" />
          </View>
        </View>
      </View>
      <InfoSection title="Personal Information">
        <View style={styles.fieldGroup}>
          <Text style={[styles.fieldLabel, { color: c.textMuted }]}>Full Name</Text>
          <TextInput
            style={[styles.fieldInput, { color: c.text, borderColor: c.border, backgroundColor: c.inputBg }]}
            value={fullName}
            onChangeText={setFullName}
            placeholder="Enter your full name"
            placeholderTextColor={c.textLight}
            testID="edit-name-input"
          />
        </View>
        <View style={[styles.sep, { backgroundColor: c.border }]} />
        <View style={styles.fieldGroup}>
          <Text style={[styles.fieldLabel, { color: c.textMuted }]}>Nickname</Text>
          <TextInput
            style={[styles.fieldInput, { color: c.text, borderColor: c.border, backgroundColor: c.inputBg }]}
            value={nickname}
            onChangeText={setNickname}
            placeholder="Enter your nickname"
            placeholderTextColor={c.textLight}
          />
        </View>
        <View style={[styles.sep, { backgroundColor: c.border }]} />
        <View style={styles.fieldGroup}>
          <Text style={[styles.fieldLabel, { color: c.textMuted }]}>Email</Text>
          <TextInput
            style={[styles.fieldInput, { backgroundColor: c.inputBg, color: c.textMuted, borderColor: c.border }]}
            value={userProfile.email}
            editable={false}
            placeholderTextColor={c.textLight}
          />
          <Text style={[styles.fieldHint, { color: c.textLight }]}>Email cannot be changed</Text>
        </View>
        <View style={[styles.sep, { backgroundColor: c.border }]} />
        <View style={styles.fieldGroup}>
          <Text style={[styles.fieldLabel, { color: c.textMuted }]}>Phone Number</Text>
          <TextInput
            style={[styles.fieldInput, { color: c.text, borderColor: c.border, backgroundColor: c.inputBg }]}
            value={phone}
            onChangeText={setPhone}
            placeholder="Enter your phone number"
            placeholderTextColor={c.textLight}
            keyboardType="phone-pad"
          />
        </View>
      </InfoSection>
      <InfoSection title="Profile Photo (optional)">
        <View style={styles.fieldGroup}>
          <Text style={[styles.fieldLabel, { color: c.textMuted }]}>Avatar URL</Text>
          <TextInput
            style={[styles.fieldInput, { color: c.text, borderColor: c.border, backgroundColor: c.inputBg }]}
            value={avatarInput}
            onChangeText={setAvatarInput}
            placeholder="https://example.com/avatar.jpg"
            placeholderTextColor={c.textLight}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
            <Pressable
              style={[s2.avatarBtn, { borderColor: c.green }]}
              onPress={async () => {
                if (!session?.accessToken || !avatarInput.trim()) return;
                setSavingAvatar(true);
                try {
                  const base = getApiUrl().replace(/\/$/, "");
                  await fetch(`${base}/api/profile/avatar`, {
                    method: "POST",
                    headers: {
                      "Content-Type": "application/json",
                      Authorization: `Bearer ${session.accessToken}`,
                    },
                    body: JSON.stringify({ avatar_url: avatarInput.trim() }),
                  });
                  Alert.alert("Updated", "Profile photo updated.");
                } catch {
                  Alert.alert("Error", "Could not update profile photo.");
                } finally {
                  setSavingAvatar(false);
                }
              }}
            >
              <Text style={[s2.avatarBtnText, { color: c.green }]}>
                {savingAvatar ? "Saving..." : "Save avatar"}
              </Text>
            </Pressable>
            <Pressable
              style={[s2.avatarBtn, { borderColor: c.border }]}
              onPress={async () => {
                if (!session?.accessToken) return;
                setSavingAvatar(true);
                try {
                  const base = getApiUrl().replace(/\/$/, "");
                  await fetch(`${base}/api/profile/avatar`, {
                    method: "DELETE",
                    headers: {
                      Authorization: `Bearer ${session.accessToken}`,
                    },
                  });
                  setAvatarInput("");
                  Alert.alert("Removed", "Profile photo removed.");
                } catch {
                  Alert.alert("Error", "Could not remove profile photo.");
                } finally {
                  setSavingAvatar(false);
                }
              }}
            >
              <Text style={[s2.avatarBtnText, { color: c.text }]}>Remove</Text>
            </Pressable>
          </View>
        </View>
      </InfoSection>
      <Pressable style={s2.greenBtn} onPress={handleSave} testID="save-profile-btn">
        <Text style={s2.greenBtnText}>{saved ? "Saved!" : "Save"}</Text>
      </Pressable>
    </>
  );
}

function TransactionRow({ t, onPress, expanded }: { t: any; onPress: () => void; expanded: boolean }) {
  const c = useThemeColors();
  const isTopup = false;
  const d = new Date(t.date);
  const dateStr = `${d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}, ${d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}`;

  return (
    <Pressable onPress={onPress}>
      <View style={s2.txRow}>
        <View
          style={[
            s2.txIcon,
            { backgroundColor: isTopup ? c.successBg : c.errorBg },
          ]}
        >
          <Ionicons
            name={isTopup ? "arrow-up" : "arrow-down"}
            size={18}
            color={isTopup ? c.green : "#E53935"}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[s2.txTitle, { color: c.text }]}>{t.title}</Text>
          <Text style={[s2.txDate, { color: c.textLight }]}>{dateStr}</Text>
        </View>
        <Text
          style={[
            s2.txAmount,
            { color: isTopup ? c.green : "#E53935" },
          ]}
        >
          {isTopup ? "+" : "-"}${t.amount.toFixed(2)}
        </Text>
      </View>
      {expanded && (
        <View style={[s2.txDetail, { backgroundColor: c.inputBg }]}>
          <View style={s2.txDetailRow}>
            <Text style={[s2.txDetailLabel, { color: c.textMuted }]}>Type</Text>
            <Text style={[s2.txDetailValue, { color: c.text }]}>{isTopup ? "Top Up" : "Donation"}</Text>
          </View>
          <View style={s2.txDetailRow}>
            <Text style={[s2.txDetailLabel, { color: c.textMuted }]}>Amount</Text>
            <Text style={[s2.txDetailValue, { color: isTopup ? c.green : "#E53935" }]}>{isTopup ? "+" : "-"}${t.amount.toFixed(2)}</Text>
          </View>
          <View style={s2.txDetailRow}>
            <Text style={[s2.txDetailLabel, { color: c.textMuted }]}>Date</Text>
            <Text style={[s2.txDetailValue, { color: c.text }]}>{dateStr}</Text>
          </View>
          <View style={s2.txDetailRow}>
            <Text style={[s2.txDetailLabel, { color: c.textMuted }]}>Status</Text>
            <View style={[s2.txStatusBadge, { backgroundColor: c.successBg }]}>
              <Text style={s2.txStatusText}>Completed</Text>
            </View>
          </View>
          <View style={s2.txDetailRow}>
            <Text style={[s2.txDetailLabel, { color: c.textMuted }]}>Reference</Text>
            <Text style={[s2.txDetailValue, { color: c.text }]}>GBK-{t.id.slice(0, 8).toUpperCase()}</Text>
          </View>
        </View>
      )}
    </Pressable>
  );
}

function TransactionsPage() {
  const c = useThemeColors();
  const { transactions } = useApp();
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = transactions.filter((t) =>
    t.title.toLowerCase().includes(search.toLowerCase())
  );

  const grouped: Record<string, typeof transactions> = {};
  filtered.forEach((t) => {
    const d = new Date(t.date);
    const key = d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(t);
  });

  const months = Object.keys(grouped);

  return (
    <>
      <View style={[s2.searchBar, { backgroundColor: c.cardBg, borderColor: c.border }]}>
        <Ionicons name="search" size={18} color={c.textLight} />
        <TextInput
          style={[s2.searchInput, { color: c.text }]}
          placeholder="Search transactions..."
          placeholderTextColor={c.textLight}
          value={search}
          onChangeText={setSearch}
        />
        {search.length > 0 && (
          <Pressable onPress={() => setSearch("")}>
            <Ionicons name="close-circle" size={18} color={c.textLight} />
          </Pressable>
        )}
      </View>
      {months.length === 0 && (
        <View style={s2.emptyState}>
          <Ionicons name="receipt-outline" size={48} color={c.textLight} />
          <Text style={[s2.emptyText, { color: c.textLight }]}>No transactions yet</Text>
        </View>
      )}
      {months.map((month) => (
        <View key={month} style={{ marginBottom: 20 }}>
          <Text style={[s2.monthLabel, { color: c.textMuted }]}>{month}</Text>
          <View style={[styles.sectionCard, { backgroundColor: c.cardBg, shadowColor: c.cardShadow }]}>
            {grouped[month].map((t, i) => (
              <React.Fragment key={t.id}>
                {i > 0 && <View style={[styles.sep, { backgroundColor: c.border }]} />}
                <TransactionRow
                  t={t}
                  expanded={expandedId === t.id}
                  onPress={() => setExpandedId(expandedId === t.id ? null : t.id)}
                />
              </React.Fragment>
            ))}
          </View>
        </View>
      ))}
    </>
  );
}

function SettingsMainPage() {
  const c = useThemeColors();
  const { isDark } = useTheme();
  const router = useRouter();
  const menuItems = [
    { icon: "call-outline", label: "Contact", color: isDark ? "#1B2A3D" : "#E3F2FD", route: "/settings/help" },
    { icon: "help-circle-outline", label: "How to Donate", color: isDark ? "#1B2E1B" : "#E8F5E9", route: "/settings/how-to-donate" },
    { icon: "shield-checkmark-outline", label: "Privacy", color: isDark ? "#2D1B3D" : "#F3E5F5", route: "/settings/privacy-settings" },
    { icon: "settings-outline", label: "Advanced Settings", color: isDark ? "#2A2A2A" : "#F5F5F5", route: "/settings/notifications" },
  ];

  return (
    <>
      <View style={[styles.sectionCard, { backgroundColor: c.cardBg, shadowColor: c.cardShadow }]}>
        {menuItems.map((item, i) => (
          <React.Fragment key={item.label}>
            {i > 0 && <View style={[styles.sep, { backgroundColor: c.border }]} />}
            <Pressable
              style={s2.menuRow}
              onPress={() => router.push(item.route as any)}
            >
              <View style={[s2.menuIconCircle, { backgroundColor: item.color }]}>
                <Ionicons name={item.icon as any} size={20} color={c.text} />
              </View>
              <Text style={[s2.menuLabel, { color: c.text }]}>{item.label}</Text>
              <Ionicons name="chevron-forward" size={16} color={c.textLight} />
            </Pressable>
          </React.Fragment>
        ))}
      </View>
    </>
  );
}

function HowToDonatePage() {
  const c = useThemeColors();
  const { isDark } = useTheme();
  const router = useRouter();
  return (
    <>
      <View style={[styles.sectionCard, { backgroundColor: c.cardBg, shadowColor: c.cardShadow }]}>
        <Pressable
          style={s2.menuRow}
          onPress={() => router.push("/settings/help-center" as any)}
        >
          <View style={[s2.menuIconCircle, { backgroundColor: isDark ? "#1B2E1B" : "#E8F5E9" }]}>
            <Ionicons name="help-buoy-outline" size={20} color={c.green} />
          </View>
          <Text style={[s2.menuLabel, { color: c.text }]}>Help Center</Text>
          <Ionicons name="chevron-forward" size={16} color={c.textLight} />
        </Pressable>
        <View style={[styles.sep, { backgroundColor: c.border }]} />
        <Pressable
          style={s2.menuRow}
          onPress={() => router.push("/settings/terms" as any)}
        >
          <View style={[s2.menuIconCircle, { backgroundColor: isDark ? "#3D2A1B" : "#FFF3E0" }]}>
            <Ionicons name="document-text-outline" size={20} color="#FB8C00" />
          </View>
          <Text style={[s2.menuLabel, { color: c.text }]}>Subscription terms & conditions</Text>
          <Ionicons name="chevron-forward" size={16} color={c.textLight} />
        </Pressable>
      </View>
    </>
  );
}

function HelpCenterPage() {
  const c = useThemeColors();
  const faqData = [
    { q: "How do I make a donation?", a: "Navigate to the Give tab, browse organizations by category, select an organization, choose your donation amount, and confirm. Your donation is processed securely." },
    { q: "Is my donation tax-deductible?", a: "All organizations on GiveBlack are verified 501(c)(3) nonprofits. You will receive a donation receipt via email that can be used for tax purposes." },
    { q: "How do I track my donations?", a: "Visit your Profile tab to see your complete donation history, including amounts, dates, and the organizations you've supported." },
    { q: "Can I set up recurring donations?", a: "Recurring donations will be available in a future update. Currently, all donations are one-time gifts." },
    { q: "How are charities verified?", a: "Every charity undergoes a thorough vetting process. Our team verifies their 501(c)(3) status, bank information, and organizational mission before they appear on the platform." },
    { q: "How do I get a refund?", a: "Please contact support at support@giveblack.org within 48 hours of your donation. Refunds are processed on a case-by-case basis." },
  ];

  return (
    <>
      <View style={[styles.sectionCard, { backgroundColor: c.cardBg, shadowColor: c.cardShadow }]}>
        {faqData.map((item, i) => (
          <React.Fragment key={i}>
            {i > 0 && <View style={[styles.sep, { backgroundColor: c.border }]} />}
            <FAQItem question={item.q} answer={item.a} />
          </React.Fragment>
        ))}
      </View>
    </>
  );
}

function PrivacySettingsPage() {
  const c = useThemeColors();
  const { isDark } = useTheme();
  return (
    <>
      <View style={[styles.sectionCard, { backgroundColor: c.cardBg, shadowColor: c.cardShadow }]}>
        <Pressable
          style={s2.menuRow}
          onPress={() => Alert.alert("Privacy Policy", "Our privacy policy details how we collect, use, and protect your personal data. Visit giveblack.org/privacy for the full document.")}
        >
          <View style={[s2.menuIconCircle, { backgroundColor: isDark ? "#1B2A3D" : "#E3F2FD" }]}>
            <Ionicons name="shield-checkmark" size={20} color="#1976D2" />
          </View>
          <Text style={[s2.menuLabel, { color: c.text }]}>Privacy Policy</Text>
          <Ionicons name="chevron-forward" size={16} color={c.textLight} />
        </Pressable>
        <View style={[styles.sep, { backgroundColor: c.border }]} />
        <Pressable
          style={s2.menuRow}
          onPress={() =>
            Alert.alert(
              "Delete All Private Data",
              "Are you sure you want to delete all your private data? This action cannot be undone.",
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Delete",
                  style: "destructive",
                  onPress: () =>
                    Alert.alert("Data Deleted", "All your private data has been deleted."),
                },
              ]
            )
          }
        >
          <View style={[s2.menuIconCircle, { backgroundColor: isDark ? "#3D1515" : "#FFEBEE" }]}>
            <Ionicons name="trash" size={20} color="#E53935" />
          </View>
          <Text style={[s2.menuLabel, { color: "#E53935" }]}>Delete all private data</Text>
          <Ionicons name="chevron-forward" size={16} color={c.textLight} />
        </Pressable>
      </View>
    </>
  );
}

function InviteFriendsPage() {
  const c = useThemeColors();
  const [search, setSearch] = useState("");
  const [invited, setInvited] = useState<string[]>([]);

  const contacts = [
    { id: "c1", name: "Aisha Johnson", phone: "(555) 123-4567", color: "#E91E63" },
    { id: "c2", name: "Brandon Williams", phone: "(555) 234-5678", color: "#9C27B0" },
    { id: "c3", name: "Crystal Brown", phone: "(555) 345-6789", color: "#2196F3" },
    { id: "c4", name: "David Thompson", phone: "(555) 456-7890", color: "#4CAF50" },
    { id: "c5", name: "Ebony Davis", phone: "(555) 567-8901", color: "#FF9800" },
    { id: "c6", name: "Franklin Moore", phone: "(555) 678-9012", color: "#00BCD4" },
    { id: "c7", name: "Grace Taylor", phone: "(555) 789-0123", color: "#795548" },
    { id: "c8", name: "Howard Jackson", phone: "(555) 890-1234", color: "#607D8B" },
    { id: "c9", name: "Imani Harris", phone: "(555) 901-2345", color: "#F44336" },
    { id: "c10", name: "Jamal Clark", phone: "(555) 012-3456", color: "#3F51B5" },
  ];

  const filtered = contacts.filter((ct) =>
    ct.name.toLowerCase().includes(search.toLowerCase())
  );

  const toggleInvite = (id: string) => {
    setInvited((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  return (
    <>
      <View style={[s2.searchBar, { backgroundColor: c.cardBg, borderColor: c.border }]}>
        <Ionicons name="search" size={18} color={c.textLight} />
        <TextInput
          style={[s2.searchInput, { color: c.text }]}
          placeholder="Search contacts..."
          placeholderTextColor={c.textLight}
          value={search}
          onChangeText={setSearch}
        />
        {search.length > 0 && (
          <Pressable onPress={() => setSearch("")}>
            <Ionicons name="close-circle" size={18} color={c.textLight} />
          </Pressable>
        )}
      </View>
      <View style={[styles.sectionCard, { backgroundColor: c.cardBg, shadowColor: c.cardShadow }]}>
        {filtered.map((contact, i) => {
          const isInvited = invited.includes(contact.id);
          const initials = contact.name
            .split(" ")
            .map((w) => w[0])
            .join("");
          return (
            <React.Fragment key={contact.id}>
              {i > 0 && <View style={[styles.sep, { backgroundColor: c.border }]} />}
              <View style={s2.contactRow}>
                <View style={[s2.contactAvatar, { backgroundColor: contact.color }]}>
                  <Text style={s2.contactInitials}>{initials}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[s2.contactName, { color: c.text }]}>{contact.name}</Text>
                  <Text style={[s2.contactPhone, { color: c.textLight }]}>{contact.phone}</Text>
                </View>
                <Pressable
                  style={[
                    s2.inviteBtn,
                    isInvited && s2.invitedBtn,
                  ]}
                  onPress={() => toggleInvite(contact.id)}
                >
                  <Text
                    style={[
                      s2.inviteBtnText,
                      isInvited && s2.invitedBtnText,
                    ]}
                  >
                    {isInvited ? "Invited" : "Invite"}
                  </Text>
                </Pressable>
              </View>
            </React.Fragment>
          );
        })}
      </View>
    </>
  );
}

export default function SettingsDetailScreen() {
  const { page } = useLocalSearchParams<{ page: string }>();
  const router = useRouter();
  const insets = useSafeInsets();
  const bottomPad = insets.bottom;

  const titles: Record<string, string> = {
    notifications: "Notifications",
    privacy: "Privacy & Security",
    help: "Help & Support",
    terms: "Terms of Service",
    share: "Share GiveBlack",
    "edit-profile": "Edit Profile",
    "privacy-policy": "Privacy Policy",
    "terms-of-service": "Terms of Service",
    transactions: "Transactions",
    main: "Settings",
    "how-to-donate": "How to Donate",
    "help-center": "Help Center",
    "privacy-settings": "Privacy",
    invite: "Invite Friends",
  };

  const renderContent = () => {
    switch (page) {
      case "notifications":
        return <NotificationsPage />;
      case "privacy":
        return <PrivacyPage />;
      case "help":
        return <HelpPage />;
      case "terms":
        return <TermsPage />;
      case "share":
        return <SharePage />;
      case "edit-profile":
        return <EditProfilePage />;
      case "privacy-policy":
        return <PrivacyPolicyPage />;
      case "terms-of-service":
        return <TermsOfServicePage />;
      case "transactions":
        return <TransactionsPage />;
      case "main":
        return <SettingsMainPage />;
      case "how-to-donate":
        return <HowToDonatePage />;
      case "help-center":
        return <HelpCenterPage />;
      case "privacy-settings":
        return <PrivacySettingsPage />;
      case "invite":
        return <InviteFriendsPage />;
      default:
        return <Text style={[styles.legalText, { color: c.textMuted }]}>Page not found</Text>;
    }
  };

  const c = useThemeColors();

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
    <View style={[styles.container, { backgroundColor: c.background }]}>
      <AppHeader showBack title={titles[page || ""] || "Settings"} showSearch={false} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPad + 24 }]}
        keyboardDismissMode="interactive"
      >
        {renderContent()}
      </ScrollView>
    </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.cream,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 14,
    color: Colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  sectionCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    overflow: "hidden",
    shadowColor: Colors.cardShadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 1,
    shadowRadius: 4,
    elevation: 1,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 12,
  },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: Colors.cream,
    alignItems: "center",
    justifyContent: "center",
  },
  rowContent: {
    flex: 1,
  },
  rowLabel: {
    fontFamily: "Poppins_500Medium",
    fontSize: 14,
    color: Colors.primary,
  },
  rowDesc: {
    fontFamily: "Poppins_400Regular",
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  sep: {
    height: 1,
    backgroundColor: Colors.border,
    marginHorizontal: 16,
  },
  faqRow: {
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  faqHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  faqQuestion: {
    fontFamily: "Poppins_500Medium",
    fontSize: 14,
    color: Colors.primary,
    flex: 1,
    paddingRight: 10,
  },
  faqAnswer: {
    fontFamily: "Poppins_400Regular",
    fontSize: 13,
    color: Colors.textMuted,
    lineHeight: 20,
    marginTop: 10,
  },
  legalContent: {
    padding: 16,
  },
  legalDate: {
    fontFamily: "Poppins_400Regular",
    fontSize: 12,
    color: Colors.textLight,
    marginBottom: 16,
  },
  legalHeading: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 14,
    color: Colors.primary,
    marginTop: 16,
    marginBottom: 6,
  },
  legalSubheading: {
    fontFamily: "Poppins_500Medium",
    fontSize: 13,
    color: Colors.primary,
    marginTop: 10,
    marginBottom: 4,
  },
  legalText: {
    fontFamily: "Poppins_400Regular",
    fontSize: 13,
    color: Colors.textMuted,
    lineHeight: 20,
  },
  shareHero: {
    alignItems: "center",
    paddingVertical: 32,
    gap: 12,
  },
  shareIconWrap: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: Colors.gold + "18",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  shareTitle: {
    fontFamily: "Poppins_700Bold",
    fontSize: 24,
    color: Colors.primary,
  },
  shareSubtitle: {
    fontFamily: "Poppins_400Regular",
    fontSize: 14,
    color: Colors.textMuted,
    textAlign: "center",
    lineHeight: 22,
    paddingHorizontal: 20,
  },
  impactGrid: {
    flexDirection: "row",
    padding: 16,
    gap: 8,
  },
  impactItem: {
    flex: 1,
    alignItems: "center",
    backgroundColor: Colors.cream,
    borderRadius: 12,
    paddingVertical: 16,
  },
  impactValue: {
    fontFamily: "Poppins_700Bold",
    fontSize: 20,
    color: Colors.green,
  },
  impactLabel: {
    fontFamily: "Poppins_400Regular",
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 4,
  },
  fieldGroup: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  fieldLabel: {
    fontFamily: "Poppins_500Medium",
    fontSize: 12,
    color: Colors.textMuted,
    marginBottom: 6,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  fieldInput: {
    fontFamily: "Poppins_400Regular",
    fontSize: 15,
    color: Colors.primary,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: Colors.cream,
  },
  fieldHint: {
    fontFamily: "Poppins_400Regular",
    fontSize: 11,
    color: Colors.textLight,
    marginTop: 4,
  },
  saveBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
    marginBottom: 24,
  },
  saveBtnText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 16,
    color: Colors.white,
  },
});

const s2 = StyleSheet.create({
  avatarSection: {
    alignItems: "center",
    paddingVertical: 24,
  },
  avatarCircle: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: Colors.green,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontFamily: "Poppins_700Bold",
    fontSize: 28,
    color: Colors.white,
  },
  cameraOverlay: {
    position: "absolute" as const,
    bottom: 0,
    right: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: Colors.white,
  },
  greenBtn: {
    backgroundColor: Colors.green,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
    marginBottom: 24,
  },
  greenBtnText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 16,
    color: Colors.white,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.white,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 20,
    gap: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  searchInput: {
    flex: 1,
    fontFamily: "Poppins_400Regular",
    fontSize: 14,
    color: Colors.primary,
    padding: 0,
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: 60,
    gap: 12,
  },
  emptyText: {
    fontFamily: "Poppins_500Medium",
    fontSize: 15,
    color: Colors.textLight,
  },
  monthLabel: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 14,
    color: Colors.textMuted,
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  txRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 12,
  },
  txIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  txTitle: {
    fontFamily: "Poppins_500Medium",
    fontSize: 14,
    color: Colors.primary,
  },
  txDate: {
    fontFamily: "Poppins_400Regular",
    fontSize: 12,
    color: Colors.textLight,
    marginTop: 2,
  },
  txAmount: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 15,
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 12,
  },
  menuIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  menuLabel: {
    flex: 1,
    fontFamily: "Poppins_500Medium",
    fontSize: 14,
    color: Colors.primary,
  },
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 16,
    gap: 12,
  },
  contactAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  contactInitials: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 14,
    color: Colors.white,
  },
  contactName: {
    fontFamily: "Poppins_500Medium",
    fontSize: 14,
    color: Colors.primary,
  },
  contactPhone: {
    fontFamily: "Poppins_400Regular",
    fontSize: 12,
    color: Colors.textLight,
    marginTop: 2,
  },
  inviteBtn: {
    borderWidth: 1.5,
    borderColor: Colors.green,
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 6,
  },
  inviteBtnText: {
    fontFamily: "Poppins_500Medium",
    fontSize: 13,
    color: Colors.green,
  },
  invitedBtn: {
    backgroundColor: Colors.green,
    borderColor: Colors.green,
  },
  invitedBtnText: {
    color: Colors.white,
  },
  txDetail: {
    backgroundColor: "#F9F9F9",
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 12,
    padding: 16,
    gap: 12,
  },
  txDetailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  txDetailLabel: {
    fontFamily: "Poppins_400Regular",
    fontSize: 13,
    color: Colors.textMuted,
  },
  txDetailValue: {
    fontFamily: "Poppins_500Medium",
    fontSize: 13,
    color: Colors.primary,
  },
  txStatusBadge: {
    backgroundColor: "#E8F5E9",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  txStatusText: {
    fontFamily: "Poppins_500Medium",
    fontSize: 12,
    color: Colors.green,
  },
  pinSection: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 10,
  },
  pinInput: {
    fontFamily: "Poppins_400Regular",
    fontSize: 15,
    color: Colors.primary,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: Colors.cream,
    letterSpacing: 8,
    textAlign: "center",
  },
  pinSaveBtn: {
    backgroundColor: Colors.green,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  pinSaveBtnText: {
    fontFamily: "Poppins_600SemiBold",
    fontSize: 14,
    color: Colors.white,
  },
});
