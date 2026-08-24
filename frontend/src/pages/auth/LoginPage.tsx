import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { Truck, Shield, LogIn, AlertCircle } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const { login, switchUserFast } = useAuth();
  const navigate = useNavigate();

  const handleManualLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user = await login(email, password);
      if (user.role === 'ADMIN') navigate('/admin/dashboard');
      else if (user.role === 'AGENT') navigate('/agent/dashboard');
      else navigate('/customer/orders');
    } catch (err: any) {
      setError(err?.error?.message || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (demoEmail: string, demoPass: string, redirectPath: string) => {
    setError(null);
    setLoading(true);
    try {
      await switchUserFast(demoEmail, demoPass);
      navigate(redirectPath);
    } catch (err: any) {
      setError(err?.error?.message || 'Demo login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center py-12 px-6">
      <div className="w-full max-w-5xl grid md:grid-cols-2 gap-10 items-center">
        {/* Left Side: Brand & Quick Demo Logins */}
        <div className="flex flex-col gap-6">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-500/30">
              <Truck className="w-7 h-7 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-extrabold text-white">Last-Mile Tracker</h1>
              <p className="text-xs text-indigo-400 font-mono tracking-wider mt-0.5">ROLE-BASED LOGISTICS PLATFORM</p>
            </div>
          </div>

          <p className="text-base text-slate-300 leading-relaxed">
            Experience role-based delivery management with dynamic rate calculation, zone detection, 3-tier auto-assignment, and immutable tracking history.
          </p>

          <div className="glass-panel p-6">
            <div className="flex items-center gap-3 mb-4">
              <Shield className="w-5 h-5 text-cyan-400" />
              <span className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                1-Click Demo Evaluation Profiles
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <button
                onClick={() => handleDemoLogin('admin@lastmile.test', 'Admin@123', '/admin/dashboard')}
                disabled={loading}
                className="text-left p-5 rounded-lg bg-indigo-950/40 hover:bg-indigo-900/60 border border-indigo-500/30 transition group cursor-pointer min-w-0"
              >
                <div className="flex items-center justify-between gap-1 text-xs font-bold text-indigo-300 mb-2">
                  <span className="truncate">Operations Admin</span>
                  <span className="badge-role-admin shrink-0">ADMIN</span>
                </div>
                <div className="text-sm text-slate-400 font-mono truncate">admin@lastmile.test</div>
              </button>

              <button
                onClick={() => handleDemoLogin('agent.c1@lastmile.test', 'Agent@123', '/agent/dashboard')}
                disabled={loading}
                className="text-left p-5 rounded-lg bg-cyan-950/40 hover:bg-cyan-900/60 border border-cyan-500/30 transition group cursor-pointer min-w-0"
              >
                <div className="flex items-center justify-between gap-1 text-xs font-bold text-cyan-300 mb-2">
                  <span className="truncate">Karthik Raja</span>
                  <span className="badge-role-agent shrink-0">AGENT</span>
                </div>
                <div className="text-sm text-slate-400 font-mono truncate">agent.c1@lastmile.test</div>
              </button>

              <button
                onClick={() => handleDemoLogin('customer1@lastmile.test', 'Customer@123', '/customer/orders')}
                disabled={loading}
                className="text-left p-5 rounded-lg bg-emerald-950/40 hover:bg-emerald-900/60 border border-emerald-500/30 transition group cursor-pointer min-w-0"
              >
                <div className="flex items-center justify-between gap-1 text-xs font-bold text-emerald-300 mb-2">
                  <span className="truncate">Ananya Sharma</span>
                  <span className="badge-role-customer shrink-0">CUSTOMER</span>
                </div>
                <div className="text-sm text-slate-400 font-mono truncate">customer1@lastmile.test</div>
              </button>

              <button
                onClick={() => handleDemoLogin('customer2@lastmile.test', 'Customer@123', '/customer/orders')}
                disabled={loading}
                className="text-left p-5 rounded-lg bg-amber-950/40 hover:bg-amber-900/60 border border-amber-500/30 transition group cursor-pointer min-w-0"
              >
                <div className="flex items-center justify-between gap-1 text-xs font-bold text-amber-300 mb-2">
                  <span className="truncate">Rohit Verma</span>
                  <span className="badge-role-customer shrink-0">CUSTOMER</span>
                </div>
                <div className="text-sm text-slate-400 font-mono truncate">customer2@lastmile.test</div>
              </button>
            </div>
          </div>
        </div>

        {/* Right Side: Manual Login Form */}
        <div className="glass-card p-8 flex flex-col gap-5">
          <div>
            <h2 className="text-2xl font-bold text-white mb-1">Account Login</h2>
            <p className="text-sm text-slate-400">Enter your registered email and password</p>
          </div>

          {error && (
            <div className="p-4 rounded-lg bg-rose-950/40 border border-rose-500/40 text-rose-300 text-sm flex items-center gap-3">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleManualLogin} className="flex flex-col gap-6">
            <div className="form-group mb-0">
              <label className="form-label">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="form-input"
              />
            </div>

            <div className="form-group mb-0">
              <label className="form-label">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="form-input"
              />
            </div>

            <button type="submit" disabled={loading} className="btn btn-primary w-full mt-3 py-3">
              {loading ? (
                <span className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Authenticating...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <LogIn className="w-4 h-4" />
                  Sign In
                </span>
              )}
            </button>
          </form>

          <div className="pt-4 border-t border-white/10 text-center text-sm text-slate-400">
            Don't have a customer account?{' '}
            <Link to="/register" className="text-indigo-400 hover:text-indigo-300 font-semibold">
              Register now
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};