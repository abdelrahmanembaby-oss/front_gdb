import React, { useState, useEffect } from "react";
import { 
  IoCheckmarkCircle, 
  IoSparkles, 
  IoMailOutline, 
  IoPersonOutline, 
  IoArrowForward,
  IoArrowBackOutline,
  IoMapOutline
} from "react-icons/io5";
import { FcGoogle } from "react-icons/fc";
import { TbGift } from "react-icons/tb";
import { useNavigate, useSearchParams } from "react-router-dom";
import { addToast } from "@heroui/react";
import { useAuth } from '../hooks/useAuth';
import { ForgotPasswordForm } from '../components/login/ForgotPasswordForm';
import { PasswordInput } from '../components/login/PasswordInput';
import type { LoginTab } from '../components/login/types';

const PASSWORD_POLICY = "Min 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special.";
const isStrongPassword = (value: string) =>
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(value);

const Signup: React.FC = () => {
  const { isAuthenticated, register, login, requestOtp, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  
  const [mode, setMode] = useState<LoginTab>('register');
  const [isLoading, setIsLoading] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [resendTimer]);
  
  const [formData, setFormData] = useState({
    email: "",
    password: "",
    confirmPassword: "",
    firstName: "",
    lastName: "",
    otp: "",
    referralCode: "",
    inviteCode: "",
  });

  const [isInviteValid, setIsInviteValid] = useState<boolean | null>(null);
  const [isCheckingInvite, setIsCheckingInvite] = useState(false);

  const refCode = searchParams.get('ref') || formData.referralCode;
  const inviteCode = searchParams.get('invite') || "";
  const hasInviteLink = !!searchParams.get('invite');

  // Validate invite code on mount or when it changes
  useEffect(() => {
    const validateInvite = async () => {
      // Only validate if we are in register mode and have an invite code
      if (mode !== 'register' || !inviteCode) {
        setIsInviteValid(null);
        return;
      }

      setIsCheckingInvite(true);
      try {
        const ax = require('../axios/Axios').default;
        const response = await ax.post("/auth/invite/validate", { code: inviteCode });
        setIsInviteValid(response.data.valid);
        
        if (!response.data.valid) {
          addToast({
            title: "Invalid Invite",
            description: "The invitation link you're using is invalid or has already been used.",
            color: "danger"
          });
        }
      } catch (err) {
        console.error("Invite validation failed:", err);
        setIsInviteValid(false);
        // We treat errors as invalid to be safe
      } finally {
        setIsCheckingInvite(false);
      }
    };

    validateInvite();
  }, [inviteCode, mode]);

  useEffect(() => {
    if (isAuthenticated) {
      navigate("/session");
    }
  }, [isAuthenticated, navigate]);

  // Optional tab override from URL (?tab=referrals|login|register)
  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'login' || tabParam === 'register') {
      setMode(tabParam as LoginTab);
    }
  }, [searchParams]);

  const setModeAndUrl = (nextMode: LoginTab) => {
    setMode(nextMode);

    const nextParams = new URLSearchParams(searchParams);
    if (nextMode === "login" || nextMode === "register") {
      nextParams.set("tab", nextMode);
    } else {
      nextParams.delete("tab");
    }

    // Stickiness: Keep invite code across tabs
    const currentInvite = searchParams.get('invite');
    if (currentInvite) {
      nextParams.set("invite", currentInvite);
    }

    setSearchParams(nextParams, { replace: true });
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleResendOtp = async () => {
    if (resendTimer > 0 || isLoading) return;
    setIsLoading(true);
    try {
      const trimmedEmail = formData.email.trim().toLowerCase();
      await requestOtp(trimmedEmail, "register", inviteCode || undefined);
      setResendTimer(60);
      addToast({
        title: "OTP Resent",
        description: "A new verification code has been sent to your email.",
        color: "success",
      });
    } catch (err: any) {
      console.error(err);
      const detail = err?.response?.data?.detail;
      const errorMessage = typeof detail === 'string' ? detail : (detail?.message ?? "Failed to resend OTP");
      addToast({ title: "Error", description: errorMessage, color: "danger" });
    } finally {
      setIsLoading(false);
    }
  };

  const onSubmit = async (e: React.FormEvent) => {
    e?.preventDefault();
    setIsLoading(true);

    try {
      const trimmedEmail = formData.email.trim().toLowerCase();

      // --- FORGOT PASSWORD ---
      if (mode === "forgot") {
        await api.post("/auth/forgot-password", { email: trimmedEmail });
        addToast({
          title: "Check your email",
          description: "We've sent you a password reset link.",
          color: "primary",
        });
        setModeAndUrl("login");
        return;
      }

      // --- LOGIN LOGIC ---
      if (mode === "login") {
        if (!trimmedEmail || !formData.password) {
          addToast({ title: "Required", description: "Email and password are required", color: "warning" });
          return;
        }
        await login(trimmedEmail, formData.password);
        return;
      }

      // --- REGISTRATION LOGIC ---
      if (!otpSent) {
        if (formData.password !== formData.confirmPassword) {
          addToast({ title: "Error", description: "Passwords do not match", color: "danger" });
          return;
        }

        if (!isStrongPassword(formData.password)) {
          addToast({ title: "Weak Password", description: PASSWORD_POLICY, color: "warning" });
          return;
        }
        
        await requestOtp(trimmedEmail, "register", inviteCode || undefined);
        setOtpSent(true);
        setResendTimer(60);
        addToast({
          title: "OTP Sent",
          description: "Please check your email for the verification code.",
          color: "primary",
        });
      } else {
        await register(
          trimmedEmail,
          formData.password,
          formData.firstName,
          formData.lastName || undefined,
          formData.otp,
          refCode || undefined,
          inviteCode || undefined,
        );
        
        addToast({
          title: "Welcome!",
          description: "Your account has been created successfully.",
          color: "success",
        });
        sessionStorage.setItem("griidai_just_signed_up", "true");
        setFormData(prev => ({ ...prev, email: "" }));
      }
    } catch (err: any) {
      console.error(err);
      const detail = err?.response?.data?.detail;
      const errorMessage = typeof detail === 'string' ? detail : (detail?.message ?? "Something went wrong");
      
      if (mode === "register" && (errorMessage.includes("already registered") || errorMessage.includes("already linked to a Google account"))) {
          setModeAndUrl("login");
          setOtpSent(false);
          addToast({
            title: "Account Exists",
            description: "You already have an account. Please sign in.",
            color: "primary",
          });
          return;
      }

      addToast({ title: "Error", description: errorMessage, color: "danger" });
    } finally {
      setIsLoading(false);
    }
  };

  const getHeaderTitle = () => {
    if (mode === "forgot") return "Reset Password";
    if (mode === "login") return "Welcome Back";
    return "Create Account";
  };

  const getHeaderDesc = () => {
    if (mode === "forgot") return "Enter your email to recover your account";
    if (mode === "login") return "Sign in to access your projects";
    return "Get started with GriidAi in minutes";
  };

  // Helper to proxy the API call since we don't want to import everything
  const api = {
    post: (url: string, data: any) => {
        const ax = require('../axios/Axios').default;
        return ax.post(url, data);
    }
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(44,121,140,0.12),_transparent_28%),linear-gradient(180deg,#f8fbfc_0%,#ffffff_42%,#f4f7f8_100%)] flex justify-center px-4 sm:px-6 lg:px-8 font-sans overflow-y-scroll">
      <div className="max-w-6xl w-full grid lg:grid-cols-2 gap-10 items-start pt-10 pb-10 lg:pt-16 lg:pb-16">
        
        {/* Left Side - Benefits (Static & Locked) */}
        <div className="hidden lg:block space-y-8 sticky top-12 lg:top-24">
          <div>
            <div className="inline-flex items-center gap-2 bg-[#2C798C]/8 text-[#2C798C] px-4 py-2 rounded-full text-sm font-semibold mb-6">
              <IoSparkles className="w-4 h-4" />
              Spatial engineering, simplified
            </div>
            <h1 className="text-4xl font-bold text-slate-900 mb-4 tracking-tight leading-tight">
              Build, process, and explore geospatial data with GriidAi
            </h1>
            <p className="text-lg text-slate-600 leading-relaxed max-w-xl">
              Access powerful tools to visualize, analyze, and manage your spatial data with ease. Join our community of spatial engineers today.
            </p>
          </div>

          <div className="grid gap-4">
            {[
              { icon: IoCheckmarkCircle, title: 'Production GIS Workflows', desc: 'Move from upload to scouting, preprocessing, and analysis in one place.' },
              { icon: IoSparkles, title: 'AI-Native Spatial Operations', desc: 'Use prompts for geospatial processing without losing control over the data pipeline.' },
              { icon: IoMapOutline, title: 'High-Performance Exploration', desc: 'Experience lag-free visualization of massive datasets with our optimized spatial engine.' },
            ].map((benefit) => (
              <div key={benefit.title} className="flex items-start gap-4 p-5 bg-white rounded-2xl border border-slate-200 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md">
                <div className="w-12 h-12 bg-[#2C798C]/8 rounded-xl flex items-center justify-center flex-shrink-0">
                  <benefit.icon className="w-6 h-6 text-[#2C798C]" />
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900 text-lg">{benefit.title}</h3>
                  <p className="text-slate-600">{benefit.desc}</p>
                </div>
              </div>
            ))}
          </div>

        </div>

        {/* Right Side - Form (Dynamic) */}
        <div className="w-full">
          <div className="bg-white rounded-[2rem] shadow-2xl shadow-slate-200/70 border border-slate-200 overflow-hidden min-h-[720px] flex flex-col transition-[height] duration-300 ease-in-out">
            <div className="p-8 sm:p-12 flex-1 flex flex-col">
              <div className="text-center mb-10">
                <div className="mb-6 flex justify-center">
                  <a href="/" className="inline-flex items-center gap-2 text-[#2C798C]">
                    <img src="/logo.png" alt="GriidAi Logo" className="h-8 w-auto" />
                    <span className="font-raleway text-2xl font-bold whitespace-nowrap leading-none">
                      GriidAi
                      <sup className="italic text-[10px] ml-0.5 text-[#2C798C]/70">TM</sup>
                    </span>
                  </a>
                </div>
                <h2 className="text-3xl font-bold text-slate-900 mb-2">
                  {getHeaderTitle()}
                </h2>
                <p className="text-slate-500">
                  {getHeaderDesc()}
                </p>
              </div>

              {/* Mode Tabs */}
              {mode !== "forgot" && (
                <div className="mb-8">
                  <div className="flex rounded-2xl bg-gray-50 p-1 border border-gray-100">
                    {[
                      { key: "login", label: "Login" },
                      { key: "register", label: "Register" },
                    ].map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => {
                          setModeAndUrl(tab.key as LoginTab);
                          setOtpSent(false);
                        }}
                        className={`flex-1 py-2.5 text-sm font-semibold rounded-xl transition-all ${
                          mode === tab.key
                            ? "bg-white text-[#2C798C] shadow-sm"
                            : "text-slate-500 hover:text-slate-700"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Forgot Password Mode */}
              {mode === 'forgot' && (
                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                  <div className="space-y-1.5">
                    <label className="text-sm font-semibold text-gray-700 ml-1">Email Address</label>
                    <div className="relative">
                      <IoMailOutline className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input
                        type="email"
                        placeholder="name@company.com"
                        value={formData.email}
                        onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
                        className="w-full pl-11 pr-4 py-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#2C798C]/15 focus:border-[#2C798C] outline-none transition-all"
                      />
                    </div>
                  </div>
                  <button
                    onClick={(e) => onSubmit(e)}
                    disabled={isLoading || !formData.email}
                    className="w-full py-4 bg-[#2C798C] text-white rounded-xl font-bold shadow-lg shadow-[#2C798C]/20 hover:bg-[#256776] disabled:opacity-70"
                  >
                    {isLoading ? 'Sending...' : 'Send Reset Link'}
                  </button>
                  <button
                    onClick={() => setModeAndUrl('login')}
                    className="w-full text-center text-sm font-bold text-[#2C798C] hover:underline flex items-center justify-center gap-2"
                  >
                    <IoArrowBackOutline /> Back to Login
                  </button>
                </div>
              )}

              {/* Referrals Mode */}
              {/* Referral Badge */}
              {/* refCode && mode === 'register' && (
                <div className="mb-8 p-4 bg-green-50 border border-green-100 rounded-2xl flex items-center gap-4 animate-in fade-in slide-in-from-top-4 duration-500">
                  <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center">
                    <TbGift className="text-green-600 text-xl" />
                  </div>
                  <div>
                    <p className="text-green-800 font-semibold text-sm">Referral code applied!</p>
                    <p className="text-green-600 text-xs mt-0.5">Code: <span className="font-mono font-bold uppercase">{refCode}</span></p>
                  </div>
                </div>
              ) */}

              {(mode === 'login' || mode === 'register') && (
                <form onSubmit={onSubmit} className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
                  {mode === 'register' && !otpSent && (
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-sm font-semibold text-gray-700 ml-1">First Name</label>
                        <div className="relative group">
                          <IoPersonOutline className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-[#2C798C] transition-colors" />
                          <input
                            type="text"
                            name="firstName"
                            placeholder="John"
                            value={formData.firstName}
                            onChange={handleInputChange}
                            required
                            className="w-full pl-11 pr-4 py-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#2C798C]/15 focus:border-[#2C798C] outline-none transition-all"
                          />
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-sm font-semibold text-gray-700 ml-1">Last Name (Optional)</label>
                        <input
                          type="text"
                          name="lastName"
                          placeholder="Doe"
                          value={formData.lastName}
                          onChange={handleInputChange}
                          className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#2C798C]/15 focus:border-[#2C798C] outline-none transition-all"
                        />
                      </div>
                    </div>
                  )}

                  {!otpSent && (
                    <>
                      <div className="space-y-1.5">
                        <label className="text-sm font-semibold text-gray-700 ml-1">Email Address</label>
                        <div className="relative group">
                          <IoMailOutline className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-[#2C798C] transition-colors" />
                          <input
                            type="email"
                            name="email"
                            placeholder="name@company.com"
                            value={formData.email}
                            onChange={handleInputChange}
                            required
                            className="w-full pl-11 pr-4 py-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#2C798C]/15 focus:border-[#2C798C] outline-none transition-all"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <PasswordInput
                          value={formData.password}
                          onChange={(value) =>
                            setFormData((prev) => ({ ...prev, password: value }))
                          }
                          autoComplete={mode === "login" ? "current-password" : "new-password"}
                          label="Password"
                          description={mode === "register" ? PASSWORD_POLICY : undefined}
                        />
                        {mode === 'login' && (
                          <div className="flex justify-end items-center">
                            <button
                              type="button"
                              onClick={() => setModeAndUrl('forgot')}
                              className="text-xs font-bold text-[#2C798C] hover:underline"
                            >
                              Forgot?
                            </button>
                          </div>
                        )}
                      </div>

                      {mode === 'register' && (
                        <div className="space-y-1.5">
                          <PasswordInput
                            value={formData.confirmPassword}
                            onChange={(value) =>
                              setFormData((prev) => ({ ...prev, confirmPassword: value }))
                            }
                            autoComplete="new-password"
                            label="Confirm Password"
                          />
                        </div>
                      )}

                      {mode === 'register' && (
                        <div className="space-y-1.5">
                          <label className="text-sm font-semibold text-[#2C798C] ml-1 flex items-center gap-1">
                            Invite Code <span className="text-red-500">*</span>
                            {isCheckingInvite && <div className="w-3 h-3 border-2 border-[#2C798C]/30 border-t-[#2C798C] rounded-full animate-spin ml-2"></div>}
                            {isInviteValid === true && <IoCheckmarkCircle className="text-green-500 ml-1" />}
                          </label>
                          <div className="relative group">
                            <TbGift className={`absolute left-4 top-1/2 -translate-y-1/2 ${isInviteValid === true ? 'text-green-500' : isInviteValid === false ? 'text-red-500' : inviteCode ? 'text-[#2C798C]' : 'text-gray-400'}`} />
                            <input
                              type="text"
                              name="inviteCode"
                              placeholder="GRIID-XXXXXX"
                              onChange={handleInputChange}
                            required
                            readOnly
                            value={hasInviteLink ? inviteCode : "Invite link required"}
                            className={`w-full pl-11 pr-4 py-3.5 border rounded-xl outline-none transition-all ${
                                isInviteValid === true 
                                  ? 'bg-green-50/30 border-green-200 text-green-700' 
                                  : isInviteValid === false 
                                    ? 'bg-red-50/30 border-red-200 text-red-700'
                                    : hasInviteLink
                                      ? 'bg-blue-50/50 border-[#2C798C]/30 text-[#2C798C] font-semibold cursor-not-allowed'
                                      : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                              }`}
                            />
                          </div>
                          {isInviteValid === false ? (
                            <p className="text-[10px] text-red-500 font-medium ml-1">This invitation link is invalid or expired.</p>
                          ) : isInviteValid === true ? (
                            <p className="text-[10px] text-green-600 font-medium ml-1">Invitation verified</p>
                          ) : hasInviteLink ? (
                            <p className="text-[10px] text-[#2C798C] font-medium ml-1">Unique invite code automatically applied</p>
                          ) : (
                            <p className="text-[10px] text-slate-500 font-medium ml-1">
                              Use the invitation link you received. This field is auto-filled and cannot be edited.
                            </p>
                          )}
                        </div>
                      )}

                      {/* mode === 'register' && (
                        <div className="space-y-1.5 opacity-50 pointer-events-none">
                          <label className="text-sm font-semibold text-gray-700 ml-1">Referral Code (Optional)</label>
                          <input
                            type="text"
                            name="referralCode"
                            placeholder="GRIID-XXXXXX"
                            value={formData.referralCode}
                            onChange={handleInputChange}
                            className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-xl outline-none transition-all"
                          />
                        </div>
                      ) */}
                    </>
                  )}

                  {otpSent && (
                    <div className="space-y-1.5 animate-in zoom-in-95 duration-300">
                      <label className="text-sm font-semibold text-gray-700 ml-1 text-center block">Verification Code</label>
                      <input
                        type="text"
                        name="otp"
                        placeholder="Enter 6-digit code"
                        value={formData.otp}
                        onChange={handleInputChange}
                        required
                        maxLength={6}
                        className="w-full px-4 py-4 bg-slate-50 border-2 border-[#2C798C]/20 rounded-2xl text-center text-2xl font-bold tracking-widest focus:border-[#2C798C] outline-none transition-all"
                      />
                      <p className="text-xs text-center text-gray-500 mt-2">Sent to {formData.email}</p>
                      
                      <div className="flex flex-col items-center gap-2 mt-4">
                        <button 
                          type="button"
                          onClick={handleResendOtp}
                          disabled={resendTimer > 0 || isLoading}
                          className={`text-xs font-bold transition-all ${
                            resendTimer > 0 
                              ? "text-gray-400 cursor-not-allowed" 
                              : "text-[#2C798C] hover:underline"
                          }`}
                        >
                          {resendTimer > 0 
                            ? `Resend code in ${resendTimer}s` 
                            : "Resend code"}
                        </button>
                        
                        <button 
                          type="button"
                          onClick={() => {
                            setOtpSent(false);
                            setResendTimer(0);
                          }}
                          className="text-xs font-bold text-gray-400 hover:text-gray-600 transition-all"
                        >
                          Change email or password
                        </button>
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isLoading || isCheckingInvite || (mode === 'register' && (isInviteValid === false || !hasInviteLink))}
                    className={`w-full py-4 bg-[#2C798C] text-white rounded-xl font-bold text-lg shadow-lg shadow-[#2C798C]/20 hover:bg-[#256776] hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2 ${
                      (isLoading || isCheckingInvite || (mode === 'register' && (isInviteValid === false || !hasInviteLink))) ? 'opacity-50 cursor-not-allowed' : ''
                    }`}
                  >
                    {isLoading || isCheckingInvite ? (
                      <div className="w-6 h-6 border-3 border-white/30 border-t-white rounded-full animate-spin"></div>
                    ) : (
                      <>
                        {mode === 'login' ? 'Sign In' : (otpSent ? 'Verify & Finish' : 'Create Account')}
                        {!otpSent && <IoArrowForward className="text-xl" />}
                      </>
                    )}
                  </button>

                  <div className="mt-8">
                    <div className="relative">
                      <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-gray-100"></div></div>
                      <div className="relative flex justify-center text-sm"><span className="px-4 bg-white text-gray-400 uppercase tracking-widest text-xs font-bold">Or continue with</span></div>
                    </div>

                    <div className="mt-6">
                      <button
                        type="button"
                        onClick={() => {
                          if (mode === 'register' && (!hasInviteLink || isInviteValid === false)) {
                            addToast({
                              title: "Invite Link Required",
                              description: isInviteValid === false ? "The invitation link you're using is invalid." : "Please open the invitation link you received to sign up.",
                              color: "warning"
                            });
                            return;
                          }
                          loginWithGoogle(mode === 'register' ? refCode : undefined, mode === 'register' ? inviteCode : undefined)
                        }}
                        disabled={isCheckingInvite || (mode === 'register' && isInviteValid === false)}
                        className={`w-full flex items-center justify-center gap-3 px-4 py-3.5 border-2 rounded-xl font-semibold transition-all ${
                          (isCheckingInvite || (mode === 'register' && (!hasInviteLink || isInviteValid === false)))
                            ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed opacity-70' 
                            : 'border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300'
                        }`}
                      >
                        <FcGoogle className="text-2xl" />
                        {mode === 'register' ? 'Sign up with Google' : 'Sign in with Google'}
                      </button>
                    </div>
                  </div>

                  <p className="mt-10 text-center text-sm text-gray-500">
                    {mode === 'login' ? "Don't have an account?" : "Already have an account?"}{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setModeAndUrl(mode === 'login' ? 'register' : 'login');
                        setOtpSent(false);
                      }}
                      className="text-[#2C798C] font-bold hover:underline ml-1"
                    >
                      {mode === 'login' ? 'Sign up' : 'Sign in'}
                    </button>
                  </p>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Signup;
