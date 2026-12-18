import React from "react";
import { createRoot } from "react-dom/client";
import { Dashboard } from "@/components/dashboard/Dashboard";
import { Journal } from "@/components/journal/Journal";
import { Analytics } from "@/components/analytics/Analytics";
import { TradingViewCharts } from "@/components/tradingview/TradingViewCharts";
import { MarketOverview } from "@/components/tradingview/MarketOverview";
import { News } from "@/components/news/News";
import { ToDoList } from "@/components/todo/ToDoList";
import { Membership } from "@/components/membership/Membership";
import { Tutorials } from "@/components/tutorials/Tutorials";
import { EBookStore } from "@/components/ebooks/EBookStore";
import { Blog } from "@/components/blog/Blog";
import { Settings } from "@/components/settings/Settings";
import { HelpSupport } from "@/components/help/HelpSupport";
import { AdminPanel } from "@/components/admin/AdminPanel";
import { AccessProvider } from "@/components/access/AccessContext";
import { AuthGate } from "@/components/auth/AuthGate";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AccessProvider><AuthGate><Dashboard renderPage={(page, navigate) => page === "Journal" ? <Journal onNavigate={navigate} /> : page === "Analytics" ? <Analytics onMembership={() => navigate("Membership")} /> : page === "Market Overview" ? <MarketOverview /> : page === "News" ? <News /> : page === "TradingView Charts" ? <TradingViewCharts /> : page === "To-Do List" ? <ToDoList /> : page === "Membership" ? <Membership /> : page === "Tutorials" ? <Tutorials /> : page === "E-Book Store" ? <EBookStore /> : page === "Blog" ? <Blog /> : page === "Settings" ? <Settings onNavigate={navigate} /> : page === "Admin Panel" ? <AdminPanel /> : <HelpSupport onMembership={() => navigate("Membership")} />} /></AuthGate></AccessProvider>
  </React.StrictMode>,
);
