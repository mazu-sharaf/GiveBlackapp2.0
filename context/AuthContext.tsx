import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from "react";
import { Alert, AppState, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { getApiUrl } from "@/lib/query-client";

interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone?: string;
  type: "donor" | "charity";
  zipCode?: string;
  collegeAttended?: boolean;
  charityName?: string;
  charityCategory?: string;
  charityDescription?: string;
  charityUrl?: string;
}

interface SessionData {
  accessToken: string;
  refreshToken: string | null;
}

interface DonationSummary {
  total_amount_cents: number;
  donation_count: number;
  first_donation_at: string | null;
  last_donation_at: string | null;
  rank: number | null;
}

interface AuthContextValue {
  user: UserProfile | null;
  session: SessionData | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isGuest: boolean;
  avatarUrl?: string | null;
  donationSummary?: DonationSummary | null;
  login: (email: string, password: string, type: "donor" | "charity") => Promise<{ success: boolean; error?: string; errorType?: "invalid_credentials" | "email_not_confirmed" | "network" | "other" }>;
  guestLogin: () => Promise<void>;
  signUpDonor: (data: { name: string; email: string; password: string; zipCode: string; collegeAttended: boolean }) => Promise<boolean>;
  signUpCharity: (data: { charityName: string; category: string; description: string; url: string; name: string; email: string; password: string }) => Promise<boolean>;
  requestResetCode: (email: string) => Promise<{ success: boolean; error?: string; rateLimited?: boolean }>;
  confirmResetPassword: (email: string, code: string, newPassword: string) => Promise<{ success: boolean; error?: string }>;
  updateProfile: (data: Partial<UserProfile>) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const SESSION_TIMEOUT_MS = 30 * 60 * 1000;
const TOKEN_KEY = "@gb_access_token";
const REFRESH_TOKEN_KEY = "@gb_refresh_token";
const USER_KEY = "@gb_user";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [session, setSession] = useState<SessionData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isGuest, setIsGuest] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [donationSummary, setDonationSummary] = useState<DonationSummary | null>(null);
  const lastActivityRef = useRef(Date.now());

  const resetActivityTimer = useCallback(() => {
    lastActivityRef.current = Date.now();
  }, []);

  // Load saved session on mount
  useEffect(() => {
    async function loadSession() {
      try {
        const [token, refreshToken, userData] = await Promise.all([
          AsyncStorage.getItem(TOKEN_KEY),
          AsyncStorage.getItem(REFRESH_TOKEN_KEY),
          AsyncStorage.getItem(USER_KEY)
        ]);

        if (token && userData) {
          setSession({ accessToken: token, refreshToken });
          const parsed = JSON.parse(userData) as UserProfile;
          setUser(parsed);
          setAvatarUrl((parsed as any).avatar_url || null);
        }
      } catch (e) {
        console.log("Failed to load session:", e);
      } finally {
        setIsLoading(false);
      }
    }
    loadSession();
  }, []);

  useEffect(() => {
    if (!session) return;

    function checkTimeout() {
      const elapsed = Date.now() - lastActivityRef.current;
      if (elapsed > SESSION_TIMEOUT_MS) {
        logout();
      }
    }

    const interval = setInterval(checkTimeout, 60000);

    const handleAppState = (state: string) => {
      if (state === "active") {
        checkTimeout();
        resetActivityTimer();
      }
    };

    const sub = AppState.addEventListener("change", handleAppState);

    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, [session, resetActivityTimer]);

  function isNetworkError(msg: string): boolean {
    const lower = msg.toLowerCase();
    return lower.includes("network request failed") || lower.includes("fetch failed") || lower.includes("networkerror") || lower.includes("timeout") || lower.includes("aborted");
  }

  async function refreshAccessToken(): Promise<string | null> {
    try {
      const refreshToken = await AsyncStorage.getItem(REFRESH_TOKEN_KEY);
      if (!refreshToken) return null;

      const baseUrl = getApiUrl().replace(/\/$/, "");
      const response = await fetch(`${baseUrl}/api/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });

      if (!response.ok) return null;

      const data = await response.json();
      if (data.accessToken) {
        await AsyncStorage.setItem(TOKEN_KEY, data.accessToken);
        if (data.refreshToken) {
          await AsyncStorage.setItem(REFRESH_TOKEN_KEY, data.refreshToken);
        }
        setSession({ accessToken: data.accessToken, refreshToken: data.refreshToken || refreshToken });
        return data.accessToken;
      }
      return null;
    } catch (e: unknown) {
      console.log("Token refresh failed:", e instanceof Error ? e.message : String(e));
      return null;
    }
  }

  async function apiCall(endpoint: string, method: string, body?: Record<string, unknown>): Promise<Record<string, unknown>> {
    const baseUrl = getApiUrl().replace(/\/$/, "");
    const token = session?.accessToken;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    let response = await fetch(`${baseUrl}${endpoint}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    if (response.status === 401 && token) {
      const newToken = await refreshAccessToken();
      if (newToken) {
        headers["Authorization"] = `Bearer ${newToken}`;
        response = await fetch(`${baseUrl}${endpoint}`, {
          method,
          headers,
          body: body ? JSON.stringify(body) : undefined,
        });
      } else {
        await logout();
        throw new Error("Session expired. Please log in again.");
      }
    }

    if (response.status === 204 || response.headers.get("content-length") === "0") {
      if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
      }
      return {};
    }

    const data = await response.json();
    
    if (!response.ok) {
      throw new Error(data.error || `Request failed with status ${response.status}`);
    }

    return data;
  }

  async function login(email: string, password: string, type: "donor" | "charity"): Promise<{ success: boolean; error?: string; errorType?: "invalid_credentials" | "email_not_confirmed" | "network" | "other" }> {
    if (!email.trim() || !password.trim()) {
      return { success: false, error: "Please enter email and password." };
    }

    // Clear any existing guest session
    setIsGuest(false);

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const data = await apiCall("/api/auth/login", "POST", {
          email: email.trim().toLowerCase(),
          password,
        });

        if (data.accessToken && data.user) {
          const serverType: "donor" | "charity" =
            (data.user.type === "charity" || data.user.role === "charity_owner") ? "charity" : "donor";

          // Prevent charity accounts from logging into the donor app
          if (type === "donor" && serverType === "charity") {
            return {
              success: false,
              error:
                "This email is registered as a charity / organization account. Please use the charity / organization dashboard to log in.",
              errorType: "other",
            };
          }

          // Prevent donor accounts from logging into the charity login
          if (type === "charity" && serverType === "donor") {
            return {
              success: false,
              error:
                "This email is registered as a donor account. Only approved charities and organizations can log in here.",
              errorType: "other",
            };
          }

          // Prepare user profile
          const userProfile: UserProfile = {
            id: data.user.id,
            name: data.user.full_name || data.user.name || "User",
            email: data.user.email,
            type: serverType,
            phone: data.user.phone,
            zipCode: data.user.zip_code || data.user.zipCode,
            collegeAttended: data.user.college_attended || data.user.collegeAttended,
            charityName: data.user.charity_name || data.user.charityName,
            charityCategory: data.user.charity_category || data.user.charityCategory,
            charityDescription: data.user.charity_description || data.user.charityDescription,
            charityUrl: data.user.charity_url || data.user.charityUrl,
          };

          // Save tokens and user data
          await Promise.all([
            AsyncStorage.setItem(TOKEN_KEY, data.accessToken),
            AsyncStorage.setItem(REFRESH_TOKEN_KEY, data.refreshToken || ""),
            AsyncStorage.setItem(USER_KEY, JSON.stringify(userProfile)),
          ]);

          setSession({ accessToken: data.accessToken, refreshToken: data.refreshToken });
          setUser(userProfile);
          setAvatarUrl(data.user.avatar_url || null);
          try {
            const baseUrl = getApiUrl().replace(/\/$/, "");
            const summaryRes = await fetch(`${baseUrl}/api/me/donations/summary`, {
              headers: { Authorization: `Bearer ${data.accessToken}` },
            });
            if (summaryRes.ok) {
              const summaryJson = await summaryRes.json();
              setDonationSummary(summaryJson as DonationSummary);
            }
          } catch {
            // non-fatal
          }
          resetActivityTimer();
          console.log("✅ Login successful for:", userProfile.email);
          return { success: true };
        }

        return { success: false, error: "Login failed", errorType: "other" };
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        console.log("Login error:", message);
        
        if (isNetworkError(message)) {
          if (attempt === 0) { 
            await new Promise(r => setTimeout(r, 1000)); 
            continue; 
          }
          return { success: false, error: "Unable to connect. Please check your internet connection and try again.", errorType: "network" };
        }
        
        if (message.includes("Invalid credentials") || message.includes("Invalid email")) {
          return { success: false, error: "Invalid email or password. Please try again.", errorType: "invalid_credentials" };
        }
        
        if (attempt === 0) { 
          await new Promise(r => setTimeout(r, 1000)); 
          continue; 
        }
        
        return { success: false, error: message, errorType: "other" };
      }
    }
    return { success: false, error: "Unable to connect. Please check your internet connection and try again.", errorType: "network" };
  }

  async function signUpDonor(data: { name: string; email: string; password: string; zipCode: string; collegeAttended: boolean }): Promise<boolean> {
    if (!data.name.trim() || !data.email.trim() || !data.password.trim()) {
      Alert.alert("Error", "Please fill in all required fields");
      return false;
    }

    if (data.password.length < 6) {
      Alert.alert("Error", "Password must be at least 6 characters");
      return false;
    }

    // Clear any existing guest session
    setIsGuest(false);

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const result = await apiCall("/api/auth/signup/donor", "POST", {
          name: data.name.trim(),
          email: data.email.trim().toLowerCase(),
          password: data.password,
          zipCode: data.zipCode.trim(),
          collegeAttended: data.collegeAttended,
        });

        if (result.success || result.user) {
          console.log("✅ Signup successful, auto-logging in...");
          // Auto-login after successful signup
          const loginResult = await login(data.email, data.password, "donor");
          if (loginResult.success) {
            console.log("✅ Auto-login successful");
            return true;
          } else {
            Alert.alert("Success", "Account created! Please log in.", [
              { text: "OK", onPress: () => router.replace("/(auth)/donor-login") }
            ]);
            return true;
          }
        }

        Alert.alert("Sign Up Error", "Failed to create account");
        return false;
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        console.log("Signup error:", message);
        
        if (isNetworkError(message)) {
          if (attempt === 0) { 
            await new Promise(r => setTimeout(r, 1000)); 
            continue; 
          }
          Alert.alert("Connection Error", "Unable to connect. Please check your internet connection and try again.");
          return false;
        }
        
        if (message.includes("already in use") || message.includes("already registered") || message.includes("already exists")) {
          Alert.alert("Account Exists", "An account with this email already exists. Please log in instead.", [
            { text: "Cancel" },
            { text: "Log In", onPress: () => router.replace("/(auth)/donor-login") }
          ]);
          return false;
        }
        
        if (attempt === 0) { 
          await new Promise(r => setTimeout(r, 1000)); 
          continue; 
        }
        
        Alert.alert("Sign Up Error", message);
        return false;
      }
    }
    Alert.alert("Connection Error", "Unable to connect. Please check your internet connection and try again.");
    return false;
  }

  async function signUpCharity(data: { charityName: string; category: string; description: string; url: string; name: string; email: string; password: string }): Promise<boolean> {
    if (!data.name.trim() || !data.email.trim() || !data.password.trim()) {
      Alert.alert("Error", "Please fill in all required fields");
      return false;
    }

    if (data.password.length < 6) {
      Alert.alert("Error", "Password must be at least 6 characters");
      return false;
    }

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const result = await apiCall("/api/auth/signup/charity", "POST", {
          name: data.name.trim(),
          email: data.email.trim().toLowerCase(),
          password: data.password,
          charityName: data.charityName,
          category: data.category,
          description: data.description,
          url: data.url,
        });

        if (result.success) {
          return true;
        }

        Alert.alert("Sign Up Error", "Failed to create charity account");
        return false;
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        
        if (isNetworkError(message)) {
          if (attempt === 0) { 
            await new Promise(r => setTimeout(r, 1000)); 
            continue; 
          }
          Alert.alert("Connection Error", "Unable to connect. Please check your internet connection and try again.");
          return false;
        }
        
        if (message.includes("already in use") || message.includes("already registered")) {
          Alert.alert("Account Exists", "An account with this email already exists.");
          return false;
        }
        
        if (attempt === 0) { 
          await new Promise(r => setTimeout(r, 1000)); 
          continue; 
        }
        
        Alert.alert("Sign Up Error", message);
        return false;
      }
    }
    Alert.alert("Connection Error", "Unable to connect. Please check your internet connection and try again.");
    return false;
  }

  async function requestResetCode(email: string): Promise<{ success: boolean; error?: string; rateLimited?: boolean }> {
    if (!email.trim()) {
      return { success: false, error: "Please enter your email address" };
    }
    try {
      const baseUrl = getApiUrl().replace(/\/$/, "");
      const response = await fetch(`${baseUrl}/api/auth/request-password-reset`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      if (response.status === 429) {
        const data = await response.json();
        return { success: false, error: data.error || "Too many requests. Please try again later.", rateLimited: true };
      }
      if (!response.ok) {
        const data = await response.json();
        return { success: false, error: data.error || "Failed to send reset code" };
      }
      return { success: true };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      if (isNetworkError(message)) {
        return { success: false, error: "Unable to connect. Please check your internet connection." };
      }
      return { success: false, error: message };
    }
  }

  async function confirmResetPassword(email: string, code: string, newPassword: string): Promise<{ success: boolean; error?: string }> {
    if (!email.trim() || !code.trim() || !newPassword.trim()) {
      return { success: false, error: "All fields are required" };
    }
    if (newPassword.length < 6) {
      return { success: false, error: "Password must be at least 6 characters" };
    }
    try {
      const baseUrl = getApiUrl().replace(/\/$/, "");
      const response = await fetch(`${baseUrl}/api/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          code,
          newPassword,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        return { success: false, error: data.error || "Failed to reset password" };
      }
      return { success: true };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      if (isNetworkError(message)) {
        return { success: false, error: "Unable to connect. Please check your internet connection." };
      }
      return { success: false, error: message };
    }
  }

  function updateProfile(data: Partial<UserProfile>) {
    setUser((prev) => (prev ? { ...prev, ...data } : prev));
    // Update stored user data
    if (user) {
      const updated = { ...user, ...data };
      AsyncStorage.setItem(USER_KEY, JSON.stringify(updated)).catch(() => {});
    }
  }

  async function guestLogin() {
    console.log("🔓 Guest login initiated");
    let guestId: string | null = null;
    try {
      guestId = await AsyncStorage.getItem("@gb_guest_id");
    } catch (e: unknown) {
      console.log("Failed to read guest ID:", e instanceof Error ? e.message : String(e));
    }
    if (!guestId) {
      guestId = "guest-" + Date.now().toString() + Math.random().toString(36).substr(2, 9);
      try {
        await AsyncStorage.setItem("@gb_guest_id", guestId);
        console.log("Guest ID created:", guestId);
      } catch (e: unknown) {
        console.log("Failed to store guest ID:", e instanceof Error ? e.message : String(e));
      }
    } else {
      console.log("✅ Existing guest ID restored:", guestId);
    }
    setUser({
      id: guestId,
      name: "Guest",
      email: "",
      type: "donor",
    });
    setIsGuest(true);
    setSession(null);
  }

  async function logout() {
    console.log("🔒 Logout initiated");
    try {
      const refreshToken = session?.refreshToken;
      if (refreshToken && !isGuest) {
        try {
          await apiCall("/api/auth/logout", "POST", { refreshToken });
          console.log("✅ Backend session invalidated");
        } catch (e) {
          console.log("⚠️ Backend logout failed (continuing local logout):", e);
        }
      }
      
      // Clear all stored data
      await AsyncStorage.multiRemove([TOKEN_KEY, REFRESH_TOKEN_KEY, USER_KEY]);
      console.log("✅ Local storage cleared");
    } catch (e) {
      console.log("❌ Logout error:", e);
    }
    
    setUser(null);
    setSession(null);
    setIsGuest(false);
    console.log("✅ Logout complete");
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        isLoading,
        isAuthenticated: !!user && (!!session || isGuest),
        isGuest,
        avatarUrl,
        donationSummary,
        login,
        guestLogin,
        signUpDonor,
        signUpCharity,
        requestResetCode,
        confirmResetPassword,
        updateProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
