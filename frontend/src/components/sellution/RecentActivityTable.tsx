import React, { useState } from 'react';
import { ArrowUpDown, ChevronDown, MoreVertical, ArrowUp, ArrowDown } from 'lucide-react';

interface SellerActivity {
  id: string;
  name: string;
  email: string;
  initials: string;
  profitPct: number;
  lastDealDate: string;
  dealValue: number;
}

const initialSellers: SellerActivity[] = [
  {
    id: '1',
    name: 'Olivia Carter',
    email: 'olivia.carter@salespro.com',
    initials: 'OC',
    profitPct: 6.21,
    lastDealDate: 'Feb 8 2025',
    dealValue: 7500,
  },
  {
    id: '2',
    name: 'Jake Thompson',
    email: 'j.thompson@saleshub.com',
    initials: 'JT',
    profitPct: -1.34,
    lastDealDate: 'Feb 8 2025',
    dealValue: 9200,
  },
  {
    id: '3',
    name: 'Emily Nguyen',
    email: 'emily.nguyen@topdeals.com',
    initials: 'EN',
    profitPct: 12.13,
    lastDealDate: 'Feb 7 2025',
    dealValue: 6800,
  },
  {
    id: '4',
    name: 'Marcus Vance',
    email: 'm.vance@peakdeal.com',
    initials: 'MV',
    profitPct: 8.45,
    lastDealDate: 'Feb 6 2025',
    dealValue: 11400,
  },
  {
    id: '5',
    name: 'Sophia Rivera',
    email: 's.rivera@salespro.com',
    initials: 'SR',
    profitPct: -3.12,
    lastDealDate: 'Feb 5 2025',
    dealValue: 5300,
  },
];

export const RecentActivityTable: React.FC = () => {
  const [sellers, setSellers] = useState<SellerActivity[]>(initialSellers);
  const [sortAscending, setSortAscending] = useState<boolean>(false);
  const [monthDropdownOpen, setMonthDropdownOpen] = useState<boolean>(false);
  const [selectedMonth, setSelectedMonth] = useState<string>('Month');
  const [activeKebab, setActiveKebab] = useState<string | null>(null);

  // Toggle sorting by profit percentage
  const handleSortToggle = () => {
    const nextOrder = !sortAscending;
    setSortAscending(nextOrder);
    const sorted = [...sellers].sort((a, b) =>
      nextOrder ? a.profitPct - b.profitPct : b.profitPct - a.profitPct
    );
    setSellers(sorted);
  };

  return (
    <div className="relative rounded-[20px] bg-white/[0.04] border border-white/[0.08] backdrop-blur-xl p-6 sm:p-7 shadow-[0_20px_50px_rgba(0,0,0,0.4)] flex flex-col justify-between font-['Outfit']">
      {/* Top Header: Title, Sort Button, Month Dropdown */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <h2 className="text-xl font-semibold text-white tracking-tight">Recent Activity</h2>

        <div className="flex items-center space-x-2">
          {/* Sort Button */}
          <button
            onClick={handleSortToggle}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs font-medium text-[#D4C8FF] hover:text-white hover:bg-white/[0.08] transition-all cursor-pointer"
            title={`Sort profit ${sortAscending ? 'descending' : 'ascending'}`}
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span>Sort {sortAscending ? '↑' : '↓'}</span>
          </button>

          {/* Month Dropdown */}
          <div className="relative">
            <button
              onClick={() => setMonthDropdownOpen(!monthDropdownOpen)}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs font-medium text-[#D4C8FF] hover:text-white hover:bg-white/[0.08] transition-all cursor-pointer"
            >
              <span>{selectedMonth}</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            {monthDropdownOpen && (
              <div className="absolute right-0 top-full mt-2 w-32 rounded-xl bg-[#170E28]/95 border border-white/[0.1] shadow-2xl p-1 z-40 backdrop-blur-xl">
                {['All Time', 'February', 'January'].map((m) => (
                  <button
                    key={m}
                    onClick={() => {
                      setSelectedMonth(m);
                      setMonthDropdownOpen(false);
                    }}
                    className="w-full text-left px-3 py-1.5 rounded-lg text-xs text-[#D4C8FF] hover:text-white hover:bg-white/[0.08] transition-colors"
                  >
                    {m}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Table Container */}
      <div className="w-full overflow-x-auto scrollbar-thin scrollbar-thumb-white/10">
        <table className="w-full min-w-[520px] text-left border-collapse">
          <thead>
            <tr className="border-b border-white/[0.06] text-[#A198BA] text-xs uppercase tracking-wider">
              <th className="pb-3 font-medium">Seller's name</th>
              <th className="pb-3 font-medium">Total profit</th>
              <th className="pb-3 font-medium">Last Deal</th>
              <th className="pb-3 font-medium">Deal Value</th>
              <th className="pb-3 w-8" />
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.04] text-sm">
            {sellers.map((seller) => {
              const isPositive = seller.profitPct >= 0;
              return (
                <tr
                  key={seller.id}
                  className="hover:bg-white/[0.03] transition-colors duration-150 group"
                >
                  {/* Seller Name & Email with Initial Avatar */}
                  <td className="py-3.5 pr-4">
                    <div className="flex items-center space-x-3">
                      <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#6B3FA0]/70 to-[#C584FE]/50 border border-white/[0.12] flex items-center justify-center text-xs font-bold text-white shadow-sm shrink-0">
                        {seller.initials}
                      </div>
                      <div className="leading-tight">
                        <span className="block font-semibold text-white group-hover:text-[#D4C8FF] transition-colors">
                          {seller.name}
                        </span>
                        <span className="block text-xs text-[#A198BA]">{seller.email}</span>
                      </div>
                    </div>
                  </td>

                  {/* Total Profit Pill */}
                  <td className="py-3.5 pr-4">
                    <span
                      className={`inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        isPositive
                          ? 'bg-[#00E890]/15 text-[#00E890] border border-[#00E890]/30'
                          : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                      }`}
                    >
                      {isPositive ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
                      <span>{Math.abs(seller.profitPct).toFixed(2)}%</span>
                    </span>
                  </td>

                  {/* Last Deal Date */}
                  <td className="py-3.5 pr-4 text-xs text-white/90 font-medium">
                    {seller.lastDealDate}
                  </td>

                  {/* Deal Value */}
                  <td className="py-3.5 pr-4 text-sm font-semibold text-white">
                    ${seller.dealValue.toLocaleString()}
                  </td>

                  {/* Kebab Menu */}
                  <td className="py-3.5 text-right relative">
                    <button
                      onClick={() => setActiveKebab(activeKebab === seller.id ? null : seller.id)}
                      className="p-1 rounded-lg text-[#A198BA] hover:text-white hover:bg-white/[0.06] transition-colors"
                      aria-label="More actions"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>

                    {activeKebab === seller.id && (
                      <div className="absolute right-0 top-full mt-1 w-32 rounded-xl bg-[#170E28]/95 border border-white/[0.1] shadow-2xl p-1 z-40 backdrop-blur-xl text-left">
                        <button
                          onClick={() => setActiveKebab(null)}
                          className="w-full px-2.5 py-1.5 rounded-lg text-xs text-[#D4C8FF] hover:text-white hover:bg-white/[0.08]"
                        >
                          View Seller
                        </button>
                        <button
                          onClick={() => setActiveKebab(null)}
                          className="w-full px-2.5 py-1.5 rounded-lg text-xs text-[#D4C8FF] hover:text-white hover:bg-white/[0.08]"
                        >
                          Deals History
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
