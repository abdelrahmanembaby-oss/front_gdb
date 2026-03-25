import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { 
  IoFlash, 
  IoCheckmarkCircle, 
  IoMailOutline, 
  IoPersonOutline, 
  IoArrowForward,
  IoSparkles,
  IoArrowBackOutline
} from 'react-icons/io5';
import { TbGift } from 'react-icons/tb';
import { FcGoogle } from 'react-icons/fc';
import { useAuth } from '../hooks/useAuth';
import { addToast } from '@heroui/react';
import { SessionSelection } from '../components/login/SessionSelection';
import { ForgotPasswordForm } from '../components/login/ForgotPasswordForm';
import { PasswordInput } from '../components/login/PasswordInput';
import type { LoginTab, ActiveSession } from '../components/login/types';
import api from '../axios/Axios';

const REF_KEY = 'griidai_pending_ref';
const PASSWORD_POLICY = "Min 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special.";
const isStrongPassword = (value: string) =>
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(value);

const Signup: React.FC = () => {
  const navigate = useNavigate();
  const { isAuthenticated, register, login, requestOtp, loginWithGoogle, sessionLimitData, clearSessionLimit } = useAuth();
  const [params] = useSearchParams();
  
  const [mode, setMode] = useState<LoginTab>('register');
  const [isLoading, setIsLoading] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [activeSessions, setActiveSessions] = useState<ActiveSession[]>([]);
  
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
    referralCode: '',
    otp: '',
    agreeTerms: true,
  });

  // Sync sessionLimitData from context (Google OAuth Path)
  useEffect(() => {
    if (sessionLimitData) {
      setFormData(prev => ({ ...prev, email: sessionLimitData.email }));
      setActiveSessions(sessionLimitData.sessions);
      setMode("sessions");
    }
  }, [sessionLimitData]);

  // Referral code logic
  const refFromUrl = params.get('ref') || '';
  const refCode = useMemo(() => refFromUrl || localStorage.getItem(REF_KEY) || '', [refFromUrl]);

  useEffect(() => {
    if (refFromUrl) {
      localStorage.setItem(REF_KEY, refFromUrl);
      setFormData(prev => ({ ...prev, referralCode: refFromUrl }));
    } else {
      const stored = localStorage.getItem(REF_KEY);
      if (stored) {
        setFormData(prev => ({ ...prev, referralCode: stored }));
      }
    }
  }, [refFromUrl]);

  // Optional tab override from URL (?tab=referrals|login|register)
  useEffect(() => {
    const tabParam = params.get('tab');
    if (tabParam === 'referrals' || tabParam === 'login' || tabParam === 'register') {
      setMode(tabParam as LoginTab);
      setOtpSent(false);
    }
  }, [params]);

  // Redirect if already authenticated
  useEffect(() => {
    if (isAuthenticated) {
      navigate('/');
    }
  }, [isAuthenticated, navigate]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const onSubmit = async (e: React.FormEvent, revokeSessionId?: string) => {
    e?.preventDefault();
    setIsLoading(true);
    try {
      const trimmedEmail = formData.email.trim();

      // --- LOGIN LOGIC ---
      if (mode === "login" || mode === "sessions") {
        if (mode === "sessions" && sessionLimitData) {
          loginWithGoogle(revokeSessionId, refCode);
          return; 
        }
        
        await login(trimmedEmail, formData.password, revokeSessionId);
        addToast({ title: 'Welcome back!', color: 'success' });
        navigate('/');
      } 
      
      // --- REGISTER LOGIC ---
      else if (mode === "register") {
        if (!otpSent) {
             if (!formData.password || !formData.firstName || !formData.confirmPassword) {
                 addToast({ title: 'Error', description: 'Please fill in all required fields.', color: 'danger' });
                 setIsLoading(false);
                 return;
             }
             if (!isStrongPassword(formData.password)) {
                 addToast({ title: 'Password Policy', description: PASSWORD_POLICY, color: 'warning' });
                 setIsLoading(false);
                 return;
             }
             if (formData.password !== formData.confirmPassword) {
                 addToast({ title: 'Error', description: 'Passwords do not match.', color: 'danger' });
                 setIsLoading(false);
                 return;
             }
             await requestOtp(trimmedEmail, "register");
             setOtpSent(true);
             addToast({ title: 'Success', description: 'OTP sent to your email.', color: 'success' });
        } else {
             const referral = formData.referralCode?.trim() || refCode;
             await register(trimmedEmail, formData.password, formData.firstName, formData.lastName, formData.otp, referral);
             addToast({ title: 'Success', description: 'Account created successfully!', color: 'success' });
             navigate('/');
        }
      } 
      
      // --- FORGOT PASSWORD LOGIC ---
      else if (mode === "forgot") {
        const { data } = await api.post<{ message: string }>("/auth/forgot-password", {
          email: formData.email,
        });
        addToast({
          title: "Email Sent",
          description: data.message,
          color: "success",
        });
        setFormData(prev => ({ ...prev, email: "" }));
      }
    } catch (err: any) {
      console.error(err);
      const detail = err?.response?.data?.detail;
      
      if (err.response?.status === 403 && typeof detail === 'object' && detail.code === 'CONCURRENCY_LIMIT_REACHED') {
        setActiveSessions(detail.active_sessions);
        setMode("sessions");
        return; 
      }

      const errorMessage = typeof detail === 'string' ? detail : (detail?.message ?? "Something went wrong");
      
      if (mode === "register" && (errorMessage.includes("already registered") || errorMessage.includes("already linked to a Google account"))) {
          setMode("login");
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
    if (mode === "sessions") return "Session Limit";
    if (mode === "referrals") return "Refer & Earn Credits";
    return "Create Account";
  };

  const getHeaderDesc = () => {
    if (mode === "forgot") return "Enter your email to recover your account";
    if (mode === "login") return "Sign in to access your projects";
    if (mode === "sessions") return "You have reached the maximum concurrent sessions";
    if (mode === "referrals") return "Share GriidAi with your network and unlock usage credits";
    return "Get started with GriidAi in minutes";
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-purple-50 to-white flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-6xl w-full grid lg:grid-cols-2 gap-12 items-center">
        
        {/* Left Side - Benefits (Static) */}
        <div className="hidden lg:block space-y-8">
          <div>
            <div className="inline-flex items-center gap-2 bg-purple-100 text-[#7c5cff] px-4 py-2 rounded-full text-sm font-medium mb-6">
              <IoSparkles className="w-4 h-4" />
              Join GriidAi Today
            </div>
            <h1 className="text-4xl font-bold text-gray-900 mb-4 tracking-tight">
              Start Your Geospatial AI Journey
            </h1>
            <p className="text-lg text-gray-600 leading-relaxed">
              Unlock the power of location intelligence with our advanced AI platform.
            </p>
          </div>

          <div className="grid gap-4">
            {[
              { icon: IoFlash, title: 'Real-time Processing', desc: 'Process millions of data points in seconds' },
              { icon: IoCheckmarkCircle, title: 'AI-Powered Insights', desc: 'Machine learning models for spatial analysis' },
              { icon: TbGift, title: 'Referral Rewards', desc: 'Invite friends and earn platform credits' },
            ].map((benefit) => (
              <div key={benefit.title} className="flex items-start gap-4 p-5 bg-white rounded-2xl border border-purple-100 shadow-sm transition-transform hover:scale-[1.02]">
                <div className="w-12 h-12 bg-purple-50 rounded-xl flex items-center justify-center flex-shrink-0">
                  <benefit.icon className="w-6 h-6 text-[#7c5cff]" />
                </div>
                <div>
                  <h3 className="font-semibold text-gray-900 text-lg">{benefit.title}</h3>
                  <p className="text-gray-500">{benefit.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="p-6 bg-[#0a0618] rounded-3xl relative overflow-hidden shadow-2xl shadow-purple-500/20">
            <div className="relative z-10">
              <p className="text-white/90 italic text-lg mb-6 leading-relaxed">
                "GriidAi transformed how we analyze location data. The AI-powered insights are incredible."
              </p>
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-gradient-to-br from-[#7c5cff] to-[#7337ff] rounded-full flex items-center justify-center font-bold text-white shadow-lg">
                  JD
                </div>
                <div>
                  <p className="text-white font-semibold">John Doe</p>
                  <p className="text-white/50 text-sm">CTO, GeoTech Solutions</p>
                </div>
              </div>
            </div>
            <div className="absolute top-0 right-0 w-32 h-32 bg-[#7c5cff]/10 blur-3xl rounded-full -translate-y-1/2 translate-x-1/2"></div>
          </div>
        </div>

        {/* Right Side - Form */}
        <div className="bg-white rounded-[2rem] shadow-2xl shadow-purple-500/10 border border-gray-100 overflow-hidden">
          <div className="p-8 sm:p-12">
            <div className="text-center mb-10">
              <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-[#7c5cff] to-[#7337ff] rounded-2xl shadow-lg shadow-purple-500/30 mb-6">
                <IoFlash className="text-white text-3xl" />
              </div>
              <h2 className="text-3xl font-bold text-gray-900 mb-2">
                {getHeaderTitle()}
              </h2>
              <p className="text-gray-500">
                {getHeaderDesc()}
              </p>
            </div>

            {/* Mode Tabs */}
            {mode !== "forgot" && mode !== "sessions" && (
              <div className="mb-8">
                <div className="flex rounded-2xl bg-gray-50 p-1 border border-gray-100">
                  {[
                    { key: "login", label: "Login" },
                    { key: "register", label: "Register" },
                    { key: "referrals", label: "Referrals" },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => {
                        setMode(tab.key as LoginTab);
                        setOtpSent(false);
                      }}
                      className={`flex-1 py-2.5 text-sm font-semibold rounded-xl transition-all ${
                        mode === tab.key
                          ? "bg-white text-gray-900 shadow-sm"
                          : "text-gray-500 hover:text-gray-700"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Session Selection Mode */}
            {mode === 'sessions' && (
              <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                <SessionSelection
                  sessions={activeSessions}
                  isLoading={isLoading}
                  onSelect={(sessionId) => onSubmit(null as any, sessionId)}
                  onBack={() => {
                    setMode("login");
                    clearSessionLimit();
                  }}
                />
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
                      className="w-full pl-11 pr-4 py-3.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-[#7c5cff]/20 focus:border-[#7c5cff] outline-none transition-all"
                    />
                  </div>
                </div>
                <button
                  onClick={(e) => onSubmit(e)}
                  disabled={isLoading || !formData.email}
                  className="w-full py-4 bg-gradient-to-r from-[#7c5cff] to-[#7337ff] text-white rounded-xl font-bold shadow-xl disabled:opacity-70"
                >
                  {isLoading ? 'Sending...' : 'Send Reset Link'}
                </button>
                <button
                  onClick={() => setMode('login')}
                  className="w-full text-center text-sm font-bold text-[#7c5cff] hover:underline flex items-center justify-center gap-2"
                >
                  <IoArrowBackOutline /> Back to Login
                </button>
              </div>
            )}

            {/* Referrals Mode */}
            {mode === "referrals" && (
              <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <button
                  type="button"
                  onClick={() => navigate("/referrals")}
                  className="w-full py-4 bg-gradient-to-r from-[#7c5cff] to-[#7337ff] text-white rounded-xl font-bold text-lg shadow-xl shadow-purple-500/25 hover:shadow-purple-500/40 hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2"
                >
                  Refer & Earn Credits
                </button>
                <p className="text-sm text-gray-500 text-center">
                  Share GriidAi with your network and unlock usage credits as they get started
                </p>
                <p className="text-xs text-gray-400 text-center">
                  Sign in required to access referral link and history.
                </p>
              </div>
            )}

            {/* Referral Badge (Only in Register mode) */}
            {refCode && mode === 'register' && (
              <div className="mb-8 p-4 bg-green-50 border border-green-100 rounded-2xl flex items-center gap-4 animate-in fade-in slide-in-from-top-4 duration-500">
                <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center">
                  <TbGift className="text-green-600 text-xl" />
                </div>
                <div>
                  <p className="text-green-800 font-semibold text-sm">Referral code applied!</p>
                  <p className="text-green-600 text-xs mt-0.5">Code: <span className="font-mono font-bold uppercase select-all cursor-pointer" title="Click to select all">{refCode}</span></p>

                </div>
              </div>
            )}

            {(mode === 'login' || mode === 'register') && (
              <form onSubmit={onSubmit} className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
                {mode === 'register' && !otpSent && (
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-sm font-semibold text-gray-700 ml-1">First Name</label>
                      <div className="relative group">
                        <IoPersonOutline className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-[#7c5cff] transition-colors" />
                        <input
                          type="text"
                          name="firstName"
                          placeholder="John"
                          value={formData.firstName}
                          onChange={handleInputChange}
                          required
                          className="w-full pl-11 pr-4 py-3.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-[#7c5cff]/20 focus:border-[#7c5cff] outline-none transition-all"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-sm font-semibold text-gray-700 ml-1">Last Name</label>
                      <input
                        type="text"
                        name="lastName"
                        placeholder="Doe"
                        value={formData.lastName}
                        onChange={handleInputChange}
                        className="w-full px-4 py-3.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-[#7c5cff]/20 focus:border-[#7c5cff] outline-none transition-all"
                      />
                    </div>
                  </div>
                )}

                {!otpSent && (
                  <>
                    <div className="space-y-1.5">
                      <label className="text-sm font-semibold text-gray-700 ml-1">Email Address</label>
                      <div className="relative group">
                        <IoMailOutline className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-[#7c5cff] transition-colors" />
                        <input
                          type="email"
                          name="email"
                          placeholder="name@company.com"
                          value={formData.email}
                          onChange={handleInputChange}
                          required
                          className="w-full pl-11 pr-4 py-3.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-[#7c5cff]/20 focus:border-[#7c5cff] outline-none transition-all"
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
                            onClick={() => setMode('forgot')}
                            className="text-xs font-bold text-[#7c5cff] hover:underline"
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
                        <label className="text-sm font-semibold text-gray-700 ml-1">Referral Code (Optional)</label>
                        <input
                          type="text"
                          name="referralCode"
                          placeholder="GRIID-XXXXXX"
                          value={formData.referralCode}
                          onChange={handleInputChange}
                          className="w-full px-4 py-3.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-[#7c5cff]/20 focus:border-[#7c5cff] outline-none transition-all"
                        />
                      </div>
                    )}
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
                      className="w-full px-4 py-4 bg-gray-50 border-2 border-[#7c5cff]/30 rounded-2xl text-center text-2xl font-bold tracking-widest focus:border-[#7c5cff] outline-none transition-all"
                    />
                    <p className="text-xs text-center text-gray-500 mt-2">Sent to {formData.email}</p>
                    <button 
                      type="button"
                      onClick={() => setOtpSent(false)}
                      className="text-xs font-bold text-[#7c5cff] hover:underline block mx-auto mt-4"
                    >
                      Change email or password
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-4 bg-gradient-to-r from-[#7c5cff] to-[#7337ff] text-white rounded-xl font-bold text-lg shadow-xl shadow-purple-500/25 hover:shadow-purple-500/40 hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2 disabled:opacity-70"
                >
                  {isLoading ? (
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
                      onClick={() => loginWithGoogle(undefined, mode === 'register' ? refCode : undefined)}
                      className="w-full flex items-center justify-center gap-3 px-4 py-3.5 border-2 border-gray-50 rounded-xl font-semibold text-gray-700 hover:bg-gray-50 hover:border-gray-100 transition-all"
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
                      setMode(mode === 'login' ? 'register' : 'login');
                      setOtpSent(false);
                    }}
                    className="text-[#7c5cff] font-bold hover:underline ml-1"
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
  );
};

export default Signup;
