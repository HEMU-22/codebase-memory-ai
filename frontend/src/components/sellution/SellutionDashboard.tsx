import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { SellutionHeaderEffects } from './SellutionHeaderEffects';
import { TopNavBar } from './TopNavBar';
import { PageHeader } from './PageHeader';
import { TotalSalesCard } from './TotalSalesCard';
import { SalesTrendsCard } from './SalesTrendsCard';
import { RecentActivityTable } from './RecentActivityTable';
import { AIAssistantCard } from './AIAssistantCard';
import { ResultsCard } from './ResultsCard';

export const SellutionDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState('Dashboard');

  // Staggered card animation variants
  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 18 },
    show: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.5,
        ease: [0.16, 1, 0.3, 1],
      },
    },
  };

  return (
    <div className="relative min-h-screen w-full bg-[#0E0717] text-white overflow-x-hidden font-['Outfit'] selection:bg-[#C584FE]/30 selection:text-[#D4C8FF]">
      {/* 1. Header Starfield & Light-Streak Purple Ambient Canvas */}
      <SellutionHeaderEffects />

      {/* 2. Top Navigation Bar */}
      <TopNavBar activeTab={activeTab} onTabChange={setActiveTab} />

      {/* 3. Page Header: Title, Search, Filter, Download */}
      <PageHeader
        onSearch={(q) => console.log('Searching:', q)}
        onFilterClick={() => console.log('Filter toggled')}
        onDownloadReport={() => console.log('Downloading CSV/PDF Report')}
      />

      {/* 4. Main 12-Column Responsive Dashboard Grid */}
      <main className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 pb-14">
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="show"
          className="space-y-6"
        >
          {/* TOP ROW: Total Sales (left wide, 7 cols) + Sales Trends (right, 5 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Total Sales Card */}
            <motion.div variants={itemVariants} className="lg:col-span-7 flex flex-col">
              <TotalSalesCard />
            </motion.div>

            {/* Sales Trends Card */}
            <motion.div variants={itemVariants} className="lg:col-span-5 flex flex-col">
              <SalesTrendsCard />
            </motion.div>
          </div>

          {/* BOTTOM ROW: Recent Activity (6 cols) + AI Assistant (3 cols) + Results (3 cols) */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-6 items-stretch">
            {/* Recent Activity Table */}
            <motion.div variants={itemVariants} className="md:col-span-2 lg:col-span-6 flex flex-col">
              <RecentActivityTable />
            </motion.div>

            {/* AI Assistant Card */}
            <motion.div variants={itemVariants} className="lg:col-span-3 flex flex-col">
              <AIAssistantCard />
            </motion.div>

            {/* Results Card */}
            <motion.div variants={itemVariants} className="lg:col-span-3 flex flex-col">
              <ResultsCard />
            </motion.div>
          </div>
        </motion.div>
      </main>

      {/* Minimal Footer */}
      <footer className="relative z-10 w-full border-t border-white/[0.06] py-6 text-center text-xs text-[#A198BA]">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>&copy; {new Date().getFullYear()} Sellution Analytics Platform. All rights reserved.</span>
          <div className="flex items-center space-x-4">
            <span className="text-[#00E890]">Real-time API Sync Active</span>
            <span className="w-1 h-1 rounded-full bg-white/20" />
            <span className="hover:text-white cursor-pointer transition-colors">Privacy Policy</span>
            <span className="hover:text-white cursor-pointer transition-colors">Documentation</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
