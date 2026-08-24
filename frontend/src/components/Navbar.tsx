import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import {
  Truck, Package, MapPin, DollarSign, Users, LogOut, PlusCircle, 
  BarChart3, Percent, Menu, X
} from 'lucide-react';

export const Navbar: React.FC = () => {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const isActive = (path: string) => location.pathname === path;
  const closeMobileMenu = () => setIsMobileMenuOpen(false);

  const renderNavLinks = () => {
    if (!isAuthenticated || !user) return null;

    const linkClass = (path: string) => 
      `btn btn-sm w-full md:w-auto justify-center md:justify-start ${isActive(path) ? 'btn-primary' : 'btn-secondary'}`;

    if (user.role === 'CUSTOMER') {
      return (
        <>
          <Link to="/customer/new-order" className={linkClass('/customer/new-order')} onClick={closeMobileMenu}>
            <PlusCircle className="w-4 h-4" /> New Order
          </Link>
          <Link to="/customer/orders" className={linkClass('/customer/orders')} onClick={closeMobileMenu}>
            <Package className="w-4 h-4" /> My Orders
          </Link>
        </>
      );
    }

    if (user.role === 'AGENT') {
      return (
        <Link to="/agent/dashboard" className={linkClass('/agent/dashboard')} onClick={closeMobileMenu}>
          <Truck className="w-4 h-4" /> Agent Deliveries
        </Link>
      );
    }

    if (user.role === 'ADMIN') {
      return (
        <>
          <Link to="/admin/dashboard" className={linkClass('/admin/dashboard')} onClick={closeMobileMenu}>
            <BarChart3 className="w-4 h-4" /> KPI Overview
          </Link>
          <Link to="/admin/orders" className={linkClass('/admin/orders')} onClick={closeMobileMenu}>
            <Package className="w-4 h-4" /> All Orders
          </Link>
          <Link to="/admin/orders/new" className={linkClass('/admin/orders/new')} onClick={closeMobileMenu}>
            <PlusCircle className="w-4 h-4" /> Create Order
          </Link>
          <Link to="/admin/zones" className={linkClass('/admin/zones')} onClick={closeMobileMenu}>
            <MapPin className="w-4 h-4" /> Zones
          </Link>
          <Link to="/admin/rate-cards" className={linkClass('/admin/rate-cards')} onClick={closeMobileMenu}>
            <DollarSign className="w-4 h-4" /> Rate Cards
          </Link>
          <Link to="/admin/cod-rules" className={linkClass('/admin/cod-rules')} onClick={closeMobileMenu}>
            <Percent className="w-4 h-4" /> COD Rules
          </Link>
          <Link to="/admin/agents" className={linkClass('/admin/agents')} onClick={closeMobileMenu}>
            <Users className="w-4 h-4" /> Agents
          </Link>
        </>
      );
    }
  };

  return (
    <header className="border-b border-white/10 bg-[#0d131f]/90 backdrop-blur-md sticky top-0 z-40">
      <div className="w-full px-6 md:px-8 py-4 flex items-center justify-between gap-5">
        {/* Left Group: Brand & Desktop Nav */}
        <div className="flex items-center gap-8">
          <Link to="/" className="flex items-center gap-3 text-white no-underline group">
            <div className="w-12 h-12 md:w-14 md:h-14 shrink-0 rounded-xl bg-gradient-to-tr from-indigo-600 to-cyan-500 flex items-center justify-center shadow-md shadow-indigo-500/20 group-hover:scale-105 transition">
              <Truck className="w-6 h-6 md:w-7 md:h-7 text-white" />
            </div>
            <div className="hidden sm:block">
              <div className="font-bold text-base tracking-tight leading-tight flex items-center gap-2">
                <span>LastMile</span>
                <span className="text-cyan-400 font-extrabold">Tracker</span>
              </div>
              <div className="text-[11px] text-slate-400 tracking-wide font-mono mt-0.5 whitespace-nowrap">
                ROLE-BASED LOGISTICS
              </div>
            </div>
          </Link>

          {/* Desktop Nav Links */}
          <nav className="hidden md:flex items-center gap-2">
            {renderNavLinks()}
          </nav>
        </div>

        {/* Right Group: User Badge & Mobile Toggle */}
        <div className="flex items-center gap-4 shrink-0">
          {isAuthenticated && user ? (
            <div className="flex items-center gap-4">
              <div className="text-right hidden sm:block">
                <div className="text-xs font-bold text-white flex items-center justify-end gap-2">
                  <span>{user.name}</span>
                  <span
                    className={
                      user.role === 'ADMIN' ? 'badge-role-admin' : 
                      user.role === 'AGENT' ? 'badge-role-agent' : 'badge-role-customer'
                    }
                  >
                    {user.role}
                  </span>
                </div>
                <div className="text-xs text-slate-400 font-mono mt-0.5">{user.email}</div>
              </div>
              
              <button
                onClick={handleLogout}
                title="Logout"
                className="w-10 h-10 shrink-0 flex items-center justify-center rounded-full bg-white/5 hover:bg-rose-500/20 hover:text-rose-400 text-slate-400 border border-white/10 transition cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>

              {/* Mobile Menu Toggle */}
              <button 
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="md:hidden w-10 h-10 flex items-center justify-center rounded-lg bg-white/5 text-slate-300 border border-white/10"
              >
                {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <Link to="/login" className="btn btn-secondary btn-sm">Login</Link>
              <Link to="/register" className="btn btn-primary btn-sm">Register</Link>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Dropdown Menu */}
      {isMobileMenuOpen && isAuthenticated && (
        <div className="md:hidden border-t border-white/10 bg-[#0d131f] p-4 flex flex-col gap-2 animate-fade-in">
          {renderNavLinks()}
        </div>
      )}
    </header>
  );
};