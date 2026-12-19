import React, { useState, useEffect, lazy, Suspense } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  ArrowRight,
  ShieldCheck,
  GitBranch,
  Zap,
  Info,
  Sparkles,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useApp } from '../contexts/AppContext';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../data/constants';
import BrandLogo from '../components/common/BrandLogo';

const Modal = lazy(() => import('../components/common/Modal'));

export default function LoginPage() {
  const { login, currentUser } = useApp();
  const navigate = useNavigate();

  const [email, setEmail] = useState('employee@flowpilot.demo');
  const [password, setPassword] = useState(DEMO_PASSWORD);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const [forgotOpen, setForgotOpen] = useState(false);

  useEffect(() => {
    if (currentUser) {
      navigate('/overview', { replace: true });
    }
  }, [currentUser, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const result = await login(email, password);
    if (!result.success) {
      setError(result.error);
      return;
    }
    navigate('/overview');
  };

  const handleDemoQuickLogin = async (account) => {
    setEmail(account.email);
    setPassword(DEMO_PASSWORD);
    setError('');
    const result = await login(account.email, DEMO_PASSWORD);
    if (result.success) {
      navigate('/overview');
    } else {
      toast.error(result.error);
    }
  };

  return (
    <main className="min-h-screen bg-[#F7F6F0] flex flex-col lg:flex-row">
      {/* Left Side: Branding & Product Introduction */}
      <section
        aria-label="Product Introduction"
        className="lg:w-[48%] bg-[#174D3B] text-[#F7F6F0] p-8 sm:p-12 lg:p-14 flex flex-col justify-between relative overflow-hidden"
      >
        <div
          className="absolute inset-0 opacity-10 pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 25%, #A8C8B5 0%, transparent 45%), radial-gradient(circle at 80% 75%, #22966B 0%, transparent 50%)',
          }}
        />

        <div className="relative z-10">
          <BrandLogo dark />
          <div className="mt-10">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#113A2C]/80 border border-[#A8C8B5]/40 text-[#E9F4ED] text-xs font-medium">
              <Sparkles className="w-3.5 h-3.5 text-[#F5D98B]" />
              Enterprise Workflow Intelligence • Meridian Components
            </span>
            <h1 className="mt-5 text-3xl sm:text-4xl font-extrabold font-display tracking-tight leading-tight">
              The Unseen Machinery: Where Intent Goes to Wait
            </h1>
            <p className="mt-4 text-sm sm:text-base text-[#E9F4ED] leading-relaxed max-w-xl">
              FlowPilot AI transforms employee intent into policy-checked, multi-department workflows—eliminating silent email bottlenecks across Manager, IT, Procurement, Finance, HR, Operations, and Executive approvals.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="p-4 rounded-2xl bg-[#113A2C]/80 border border-[#A8C8B5]/25">
              <Zap className="w-5 h-5 text-[#F5D98B]" />
              <h2 className="mt-2.5 text-xs font-bold text-[#F7F6F0]">Intent Extraction</h2>
              <p className="mt-1 text-[11px] text-[#D8EDE1]">
                Parses natural language into structured budgets, vendors & priority.
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[#113A2C]/80 border border-[#A8C8B5]/25">
              <ShieldCheck className="w-5 h-5 text-[#6EE7B7]" />
              <h2 className="mt-2.5 text-xs font-bold text-[#F7F6F0]">Policy Guardrails</h2>
              <p className="mt-1 text-[11px] text-[#D8EDE1]">
                Every routing decision shows the exact policy threshold behind it.
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[#113A2C]/80 border border-[#A8C8B5]/25">
              <GitBranch className="w-5 h-5 text-[#F5B076]" />
              <h2 className="mt-2.5 text-xs font-bold text-[#F7F6F0]">Live Progression</h2>
              <p className="mt-1 text-[11px] text-[#D8EDE1]">
                Completing a step activates the next department automatically.
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-10 pt-6 border-t border-[#A8C8B5]/25 flex flex-wrap items-center justify-between gap-2 text-xs text-[#D8EDE1]">
          <span>10 Synchronised Enterprise Roles</span>
          <span>SLA Bottleneck & Audit Engine</span>
        </div>
      </section>

      {/* Right Side: Login Form & Demo Accounts */}
      <section
        aria-label="Sign In and Demo Access"
        className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-12"
      >
        <div className="w-full max-w-lg space-y-6">
          <div className="bg-white border border-[#E9E5D9] rounded-3xl p-6 sm:p-8 shadow-elevated">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-xl font-bold text-[#252B27] font-display">Sign in to FlowPilot AI</h2>
                <p className="text-xs text-[#525953] mt-0.5">
                  Access your Meridian Components workflow workspace
                </p>
              </div>
              <div className="lg:hidden">
                <BrandLogo collapsed />
              </div>
            </div>

            {error && (
              <div role="alert" className="mb-4 px-3.5 py-2.5 rounded-xl bg-[#E58B83]/20 border border-[#E58B83]/50 text-xs font-medium text-[#8E2A23]">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-xs font-semibold text-[#252B27] mb-1.5">
                  Work Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#525953] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@flowpilot.demo"
                    className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] text-[#252B27] focus:outline-none focus:border-[#174D3B] focus:bg-white transition-all"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-semibold text-[#252B27] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#525953] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter demo password"
                    className="w-full pl-10 pr-12 py-2.5 text-sm rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] text-[#252B27] focus:outline-none focus:border-[#174D3B] focus:bg-white transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[#525953] hover:text-[#174D3B] hover:bg-[#E9E5D9]/50"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs gap-2">
                <label className="inline-flex items-center gap-2 text-[#252B27] cursor-pointer min-h-[36px] py-1 pr-2">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded border-[#A8C8B5] text-[#174D3B] focus:ring-[#174D3B]"
                  />
                  Remember session
                </label>
                <button
                  type="button"
                  onClick={() => setForgotOpen(true)}
                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg font-semibold text-[#174D3B] hover:bg-[#E9F4ED] hover:underline transition-colors"
                >
                  Forgot password?
                </button>
              </div>

              <button
                type="submit"
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#174D3B] hover:bg-[#113A2C] text-[#F7F6F0] text-sm font-semibold flex items-center justify-center gap-2 shadow-sm transition-all"
              >
                Sign In to Workspace
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* Demo Auth Disclaimer */}
            <div className="mt-4 p-3 rounded-xl bg-[#E9F4ED] border border-[#A8C8B5] flex items-start gap-2 text-[11px] text-[#174D3B]">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#174D3B]" />
              <span>
                <strong>Demo Authentication (JWT + MySQL):</strong> Authenticated against the Express + MySQL backend using bcrypt-hashed credentials. For demo convenience, the JWT token is kept in tab <code>sessionStorage</code> alongside an HTTP-only cookie. Shared password: <code className="font-bold">{DEMO_PASSWORD}</code>
              </span>
            </div>
          </div>

          {/* 1-Click Role Demo Selector */}
          <div className="bg-white border border-[#E9E5D9] rounded-3xl p-5 shadow-card">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#525953]">
                Instant Demo Account Access (Password: {DEMO_PASSWORD})
              </h3>
              <span className="text-[11px] font-bold text-[#174D3B]">10 Roles</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => handleDemoQuickLogin(acc)}
                  className="text-left min-h-[48px] px-3.5 py-2.5 rounded-xl border border-[#E9E5D9] bg-[#F7F6F0] hover:bg-[#E9F4ED] hover:border-[#A8C8B5] transition-all group"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-[#252B27] group-hover:text-[#174D3B] truncate">
                      {acc.label}
                    </span>
                    <span className="text-[11px] font-semibold text-[#174D3B] shrink-0">{acc.dept}</span>
                  </div>
                  <p className="text-[11px] text-[#525953] truncate mt-0.5">{acc.email}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {forgotOpen && (
        <Suspense fallback={null}>
          <Modal
            isOpen={forgotOpen}
            onClose={() => setForgotOpen(false)}
            title="Demo Credential Recovery"
          >
            <div className="space-y-3 text-xs text-[#252B27]">
              <p>
                This frontend demonstration uses a shared demo password across all Meridian Components role accounts:
              </p>
              <div className="p-3 rounded-xl bg-[#E9F4ED] border border-[#A8C8B5] font-mono text-sm font-bold text-[#174D3B] text-center">
                {DEMO_PASSWORD}
              </div>
              <p className="text-[#525953]">
                You can also click any role card below the sign-in form to switch instantly between Employee, Manager, Department, and Admin perspectives.
              </p>
            </div>
          </Modal>
        </Suspense>
      )}
    </main>
  );
}
