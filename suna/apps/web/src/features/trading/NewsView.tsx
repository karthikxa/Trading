'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Briefcase,
  Building2,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Factory,
  Globe,
  Landmark,
  List as ListIcon,
  Lock,
  Megaphone,
  MessageSquare,
  Minus,
  Plus,
  RefreshCw,
  Search,
  TrendingUp,
  Vote,
  X,
} from 'lucide-react';
import { Badge } from '@kortix-components/badge';
import { Button } from '@kortix-components/button';
import { Calendar } from '@kortix-components/calendar';
import { Card } from '@kortix-components/card';
import { Checkbox } from '@kortix-components/checkbox';
import { Input } from '@kortix-components/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@kortix-components/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@kortix-components/popover';
import { Separator } from '@kortix-components/separator';
import { Skeleton } from '@kortix-components/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@kortix-components/table';
import {
  BellIcon,
  BellRingingIcon,
  FunnelIcon,
} from '@phosphor-icons/react';
import { SidebarToggle } from '@kortix/ui/workspace';
import { StockSymbolIcon } from '@/features/markets/StockSymbolIcon';
import indianStocksSvg from '@/features/markets/indian-stocks-svg.json';
import { useAuth } from '@/features/providers/auth-provider';
import { cn } from '@kortix/ui/lib/utils';

type ImpactLevel = 'High' | 'Medium' | 'Low';

type NewsCategory =
  | 'Central Bank / Rate Decision'
  | 'Speech / Testimony'
  | 'Inflation (CPI/PPI)'
  | 'Jobs / Employment'
  | 'GDP / Growth'
  | 'Manufacturing / PMI'
  | 'Trade Balance'
  | 'Consumer Confidence'
  | 'Elections / Political events';

type DatePreset =
  | 'Today'
  | 'Tomorrow'
  | 'This week'
  | 'Next week'
  | 'This month'
  | 'Next month'
  | 'Up Next';

interface NewsHistoryEntry {
  date: string;
  actual: string;
  actualTone?: 'positive' | 'negative' | 'neutral';
  forecast: string;
  previous: string;
}

interface EconomicNewsEvent {
  id: string;
  dateOffsetDays: number;
  time: string;
  currency: string;
  flag: string;
  impact: ImpactLevel;
  category: NewsCategory;
  title: string;
  actual?: string;
  actualTone?: 'positive' | 'negative' | 'neutral';
  forecast?: string;
  previous?: string;
  description: string;
  source: string;
  frequency: string;
  history: NewsHistoryEntry[];
}

const ALL_CURRENCIES: { code: string; flag: string }[] = [
  { code: 'INR', flag: '🇮🇳' },
  { code: 'USD', flag: '🇺🇸' },
  { code: 'EUR', flag: '🇪🇺' },
  { code: 'GBP', flag: '🇬🇧' },
  { code: 'CAD', flag: '🇨🇦' },
  { code: 'CHF', flag: '🇨🇭' },
  { code: 'JPY', flag: '🇯🇵' },
  { code: 'KRW', flag: '🇰🇷' },
  { code: 'BRL', flag: '🇧🇷' },
  { code: 'AUD', flag: '🇦🇺' },
];

const ALL_IMPACTS: ImpactLevel[] = ['High', 'Medium', 'Low'];

const ALL_CATEGORIES: NewsCategory[] = [
  'Central Bank / Rate Decision',
  'Speech / Testimony',
  'Inflation (CPI/PPI)',
  'Jobs / Employment',
  'GDP / Growth',
  'Manufacturing / PMI',
  'Trade Balance',
  'Consumer Confidence',
  'Elections / Political events',
];

const CATEGORY_ICON_MAP: Record<NewsCategory, React.ComponentType<{ className?: string }>> = {
  'Central Bank / Rate Decision': Landmark,
  'Speech / Testimony': Megaphone,
  'Inflation (CPI/PPI)': TrendingUp,
  'Jobs / Employment': Briefcase,
  'GDP / Growth': BarChart3,
  'Manufacturing / PMI': Factory,
  'Trade Balance': Globe,
  'Consumer Confidence': MessageSquare,
  'Elections / Political events': Vote,
};

const DATE_PRESETS: DatePreset[] = [
  'Today',
  'Tomorrow',
  'This week',
  'Next week',
  'This month',
  'Next month',
  'Up Next',
];

const SCANX_CATEGORIES = [
  { id: 'latest-news', label: 'Latest' },
  { id: 'stocks', label: 'Stocks' },
  { id: 'corporate-actions', label: 'Corporate Actions' },
  { id: 'earnings', label: 'Earnings' },
  { id: 'orders-deals', label: 'Orders & Deals' },
  { id: 'markets', label: 'Markets' },
  { id: 'global', label: 'Global' },
  { id: 'ipo', label: 'IPO' },
  { id: 'portfolio-news', label: 'My Stocks' },
  { id: 'news-feeds', label: 'News Flash' },
  { id: 'connect-the-dots', label: 'Connect the Dots' },
] as const;

interface ScanxArticle {
  id: string;
  title: string;
  summary: string;
  pubdate: string;
  category: string;
  subcategory: string;
  symbol: string;
  companyName: string;
  sector: string;
  marketCap: string;
  ltp: number;
  changePct: number;
  url: string;
}

const POPULAR_STOCKS = [
  { symbol: 'RELIANCE', name: 'Reliance Industries Limited' },
  { symbol: 'TCS', name: 'Tata Consultancy Services Limited' },
  { symbol: 'HDFCBANK', name: 'HDFC Bank Limited' },
  { symbol: 'ICICIBANK', name: 'ICICI Bank Limited' },
  { symbol: 'INFY', name: 'Infosys Limited' },
  { symbol: 'SBIN', name: 'State Bank of India' },
  { symbol: 'BHARTIARTL', name: 'Bharti Airtel Limited' },
  { symbol: 'ITC', name: 'ITC Limited' },
  { symbol: 'KOTAKBANK', name: 'Kotak Mahindra Bank Limited' },
  { symbol: 'LT', name: 'Larsen & Toubro Limited' },
  { symbol: 'TATAMOTORS', name: 'Tata Motors Limited' },
  { symbol: 'TATASTEEL', name: 'Tata Steel Limited' },
  { symbol: 'AXISBANK', name: 'Axis Bank Limited' },
  { symbol: 'BAJFINANCE', name: 'Bajaj Finance Limited' },
  { symbol: 'WIPRO', name: 'Wipro Limited' },
  { symbol: 'SUNPHARMA', name: 'Sun Pharmaceutical Industries' },
  { symbol: 'MARUTI', name: 'Maruti Suzuki India Limited' },
  { symbol: 'UNIONBANK', name: 'Union Bank of India' },
  { symbol: 'CENTRALBK', name: 'Central Bank of India' },
  { symbol: 'IFGLEXPOR', name: 'IFGL Refractories Limited' },
];

interface IndiaCalendarRow {
  id: string;
  dateGroup: string;
  event: string;
  importance: ImpactLevel;
  previous: string;
  actual: string;
  actualTone?: 'positive' | 'negative' | 'neutral';
  unit: string;
  upcoming?: boolean;
}

const INDIA_CALENDAR_ROWS: IndiaCalendarRow[] = [
  {
    id: 'ic-1',
    dateGroup: 'Fri, 04 Dec 2026',
    event: 'Cash Reserve Ratio',
    importance: 'Medium',
    previous: '3',
    actual: '3',
    unit: '%',
  },
  {
    id: 'ic-2',
    dateGroup: 'Fri, 04 Dec 2026',
    event: 'RBI Policy Rate',
    importance: 'High',
    previous: '5.5',
    actual: '6',
    actualTone: 'positive',
    unit: '%',
  },
  {
    id: 'ic-3',
    dateGroup: 'Fri, 04 Dec 2026',
    event: 'FX Reserves',
    importance: 'Medium',
    previous: '700.9',
    actual: '699.39',
    actualTone: 'negative',
    unit: 'US$ bn',
  },
  {
    id: 'ic-4',
    dateGroup: 'Sat, 05 Dec 2026',
    event: 'E-Way Bills',
    importance: 'Medium',
    previous: '23.32',
    actual: '-',
    unit: 'YoY%',
  },
  {
    id: 'ic-5',
    dateGroup: 'Sat, 05 Dec 2026',
    event: 'State Government Receipts',
    importance: 'Medium',
    previous: '20.5',
    actual: '-',
    unit: 'YoY%',
  },
  {
    id: 'ic-6',
    dateGroup: 'Sat, 05 Dec 2026',
    event: '2W Sales',
    importance: 'Medium',
    previous: '-28.46',
    actual: '-',
    unit: 'YoY%',
  },
  {
    id: 'ic-7',
    dateGroup: 'Sat, 05 Dec 2026',
    event: 'State Government Expenditure',
    importance: 'Medium',
    previous: '11.7',
    actual: '-',
    unit: 'YoY%',
  },
  {
    id: 'ic-8',
    dateGroup: 'Sat, 05 Dec 2026',
    event: 'Passenger Vehicle Sales',
    importance: 'Medium',
    previous: '-14.73',
    actual: '-',
    unit: 'YoY%',
  },
  {
    id: 'ic-9',
    dateGroup: 'Sat, 05 Dec 2026',
    event: 'Domestic Coal Dispatch',
    importance: 'Medium',
    previous: '21.27',
    actual: '-',
    unit: 'YoY%',
  },
  {
    id: 'ic-10',
    dateGroup: 'Sat, 05 Dec 2026',
    event: 'Tractor Sales',
    importance: 'Medium',
    previous: '3.63',
    actual: '-',
    unit: 'YoY%',
  },
  {
    id: 'ic-11',
    dateGroup: 'Sat, 05 Dec 2026',
    event: 'Coal Production',
    importance: 'Medium',
    previous: '23.03',
    actual: '-',
    unit: 'YoY%',
  },
  {
    id: 'ic-12',
    dateGroup: 'Thu, 10 Dec 2026',
    event: 'Mutual Fund Equity Inflows',
    importance: 'Medium',
    previous: '655.81',
    actual: '-',
    unit: 'Rs bn',
    upcoming: true,
  },
  {
    id: 'ic-13',
    dateGroup: 'Thu, 10 Dec 2026',
    event: 'Life Insurance Premium',
    importance: 'Medium',
    previous: '26.19',
    actual: '-',
    unit: 'YoY%',
    upcoming: true,
  },
  {
    id: 'ic-14',
    dateGroup: 'Thu, 10 Dec 2026',
    event: 'Cargo Traffic at Major Ports',
    importance: 'Medium',
    previous: '22.6',
    actual: '-',
    unit: 'YoY%',
    upcoming: true,
  },
  {
    id: 'ic-15',
    dateGroup: 'Thu, 10 Dec 2026',
    event: 'Tenders Awarded (FY Cumulative)',
    importance: 'Medium',
    previous: '-1.91',
    actual: '-',
    unit: 'YoY%',
    upcoming: true,
  },
  {
    id: 'ic-16',
    dateGroup: 'Thu, 10 Dec 2026',
    event: 'General Insurance Premium',
    importance: 'Medium',
    previous: '21.8',
    actual: '-',
    unit: 'YoY%',
    upcoming: true,
  },
  {
    id: 'ic-17',
    dateGroup: 'Fri, 11 Dec 2026',
    event: 'FX Reserves',
    importance: 'Medium',
    previous: '699.39',
    actual: '-',
    unit: 'US$ bn',
    upcoming: true,
  },
];

const ECONOMIC_EVENTS: EconomicNewsEvent[] = [
  {
    id: 'ev-1',
    dateOffsetDays: 0,
    time: '06:00',
    currency: 'USD',
    flag: '🇺🇸',
    impact: 'Low',
    category: 'Manufacturing / PMI',
    title: 'Services PMI (flash)',
    forecast: '54.1',
    previous: '53.8',
    description:
      'S&P Global Services PMI tracks business conditions across service-sector firms including output, new orders, and employment.',
    source: 'S&P Global',
    frequency: 'Monthly',
    history: [
      { date: 'Nov 14', actual: '53.8', actualTone: 'positive', forecast: '53.2', previous: '52.9' },
      { date: 'Oct 15', actual: '52.9', actualTone: 'neutral', forecast: '52.9', previous: '52.4' },
      { date: 'Sep 16', actual: '52.4', actualTone: 'negative', forecast: '53.0', previous: '53.1' },
    ],
  },
  {
    id: 'ev-2',
    dateOffsetDays: 0,
    time: '06:15',
    currency: 'EUR',
    flag: '🇪🇺',
    impact: 'Low',
    category: 'Central Bank / Rate Decision',
    title: 'German 12-Month Bubill Auction',
    actual: '2.004%',
    actualTone: 'positive',
    forecast: '2.004%',
    previous: '2.029%',
    description:
      'Average yield on 12-month German Treasury discount paper auctioned by the Deutsche Bundesbank.',
    source: 'Deutsche Bundesbank',
    frequency: 'Monthly',
    history: [
      { date: 'Nov 12', actual: '2.029%', actualTone: 'positive', forecast: '2.010%', previous: '2.045%' },
      { date: 'Oct 14', actual: '2.045%', actualTone: 'neutral', forecast: '2.045%', previous: '2.070%' },
    ],
  },
  {
    id: 'ev-3',
    dateOffsetDays: 0,
    time: '06:15',
    currency: 'KRW',
    flag: '🇰🇷',
    impact: 'Low',
    category: 'GDP / Growth',
    title: 'M3 Money Supply (Nov)',
    actual: '5,999.3B',
    actualTone: 'neutral',
    previous: '6,006.1B',
    description:
      'Broad liquidity aggregate measuring total currency in circulation and short-term institutional deposits.',
    source: 'Bank of Korea',
    frequency: 'Monthly',
    history: [
      { date: 'Oct 15', actual: '6,006.1B', actualTone: 'neutral', forecast: '6,000.0B', previous: '5,982.4B' },
    ],
  },
  {
    id: 'ev-4',
    dateOffsetDays: 0,
    time: '08:30',
    currency: 'INR',
    flag: '🇮🇳',
    impact: 'Medium',
    category: 'Inflation (CPI/PPI)',
    title: 'India CPI (YoY)',
    actual: '4.33%',
    actualTone: 'negative',
    forecast: '4.50%',
    previous: '4.71%',
    description:
      'Consumer Price Index (CPI) measures the annualized change in prices paid by Indian urban and rural consumers for a representative basket of goods and services.',
    source: 'Ministry of Statistics & Programme Implementation (MOSPI)',
    frequency: 'Monthly',
    history: [
      { date: 'Nov 12', actual: '4.71%', actualTone: 'negative', forecast: '4.85%', previous: '5.10%' },
      { date: 'Oct 14', actual: '5.10%', actualTone: 'positive', forecast: '4.95%', previous: '4.88%' },
      { date: 'Sep 12', actual: '4.88%', actualTone: 'neutral', forecast: '4.88%', previous: '4.79%' },
    ],
  },
  {
    id: 'ev-5',
    dateOffsetDays: 0,
    time: '09:00',
    currency: 'INR',
    flag: '🇮🇳',
    impact: 'Medium',
    category: 'Manufacturing / PMI',
    title: 'Industrial Production (YoY)',
    forecast: '3.8%',
    previous: '3.3%',
    description:
      'Index of Industrial Production (IIP) tracks monthly output growth across mining, manufacturing, and electricity sectors in India.',
    source: 'MOSPI India',
    frequency: 'Monthly',
    history: [
      { date: 'Nov 12', actual: '3.3%', actualTone: 'positive', forecast: '3.0%', previous: '2.8%' },
      { date: 'Oct 11', actual: '2.8%', actualTone: 'negative', forecast: '3.1%', previous: '3.4%' },
    ],
  },
  {
    id: 'ev-6',
    dateOffsetDays: 0,
    time: '10:00',
    currency: 'INR',
    flag: '🇮🇳',
    impact: 'High',
    category: 'Central Bank / Rate Decision',
    title: 'RBI Repo Rate Decision',
    forecast: '6.25%',
    previous: '6.50%',
    description:
      'The Reserve Bank of India Monetary Policy Committee announces its benchmark repo rate decision and policy stance, directly impacting Nifty Bank and rate-sensitive equities.',
    source: 'Reserve Bank of India (RBI)',
    frequency: 'Bi-Monthly',
    history: [
      { date: 'Oct 09', actual: '6.50%', actualTone: 'neutral', forecast: '6.50%', previous: '6.50%' },
      { date: 'Aug 08', actual: '6.50%', actualTone: 'neutral', forecast: '6.50%', previous: '6.50%' },
      { date: 'Jun 07', actual: '6.50%', actualTone: 'neutral', forecast: '6.50%', previous: '6.50%' },
    ],
  },
  {
    id: 'ev-7',
    dateOffsetDays: 0,
    time: '11:00',
    currency: 'USD',
    flag: '🇺🇸',
    impact: 'High',
    category: 'Inflation (CPI/PPI)',
    title: 'Core PPI (YoY)',
    forecast: '2.5%',
    previous: '2.2%',
    description:
      'Core Producer Price Index (YoY) tracks annual changes in producer prices excluding food and energy. Compare the result with forecasts.',
    source: 'US Bureau of Labor Statistics',
    frequency: 'Monthly',
    history: [
      { date: 'Nov 14', actual: '2.2%', actualTone: 'positive', forecast: '2.2%', previous: '2.1%' },
      { date: 'Oct 15', actual: '2.1%', actualTone: 'negative', forecast: '2.5%', previous: '2.1%' },
      { date: 'Sep 15', actual: '2.1%', actualTone: 'neutral', forecast: '2.1%', previous: '2.2%' },
      { date: 'Aug 15', actual: '2.2%', actualTone: 'positive', forecast: '2.1%', previous: '2.1%' },
    ],
  },
  {
    id: 'ev-8',
    dateOffsetDays: 0,
    time: '11:30',
    currency: 'INR',
    flag: '🇮🇳',
    impact: 'Medium',
    category: 'Inflation (CPI/PPI)',
    title: 'Wholesale Price Index (YoY)',
    forecast: '1.8%',
    previous: '1.3%',
    description:
      'Measures changes in prices of goods traded in bulk by wholesale businesses in India.',
    source: 'Office of the Economic Adviser, India',
    frequency: 'Monthly',
    history: [
      { date: 'Nov 14', actual: '1.3%', actualTone: 'negative', forecast: '1.6%', previous: '1.8%' },
    ],
  },
  {
    id: 'ev-9',
    dateOffsetDays: 0,
    time: '12:00',
    currency: 'USD',
    flag: '🇺🇸',
    impact: 'High',
    category: 'Consumer Confidence',
    title: 'Retail Sales (MoM)',
    forecast: '0.3%',
    previous: '0.2%',
    description:
      'Monthly change in total receipts of retail stores, a primary gauge of US consumer spending momentum.',
    source: 'US Census Bureau',
    frequency: 'Monthly',
    history: [
      { date: 'Nov 15', actual: '0.2%', actualTone: 'negative', forecast: '0.4%', previous: '0.5%' },
      { date: 'Oct 17', actual: '0.5%', actualTone: 'positive', forecast: '0.3%', previous: '0.1%' },
    ],
  },
  {
    id: 'ev-10',
    dateOffsetDays: 0,
    time: '14:30',
    currency: 'GBP',
    flag: '🇬🇧',
    impact: 'Medium',
    category: 'Jobs / Employment',
    title: 'Claimant Count Change',
    forecast: '18.4K',
    previous: '26.7K',
    description:
      'Measures the change in the number of people claiming unemployment-related benefits in the United Kingdom.',
    source: 'Office for National Statistics (UK)',
    frequency: 'Monthly',
    history: [
      { date: 'Nov 12', actual: '26.7K', actualTone: 'negative', forecast: '21.0K', previous: '10.1K' },
    ],
  },
  {
    id: 'ev-11',
    dateOffsetDays: 0,
    time: '15:00',
    currency: 'EUR',
    flag: '🇪🇺',
    impact: 'Low',
    category: 'Consumer Confidence',
    title: 'Eurozone Consumer Confidence (Flash)',
    forecast: '-13.8',
    previous: '-13.7',
    description:
      'Monthly survey measuring household sentiment regarding general economic conditions and personal finances across the Eurozone.',
    source: 'European Commission',
    frequency: 'Monthly',
    history: [
      { date: 'Nov 21', actual: '-13.7', actualTone: 'negative', forecast: '-12.4', previous: '-12.5' },
    ],
  },
  {
    id: 'ev-11b',
    dateOffsetDays: 0,
    time: '15:30',
    currency: 'INR',
    flag: '🇮🇳',
    impact: 'Medium',
    category: 'Trade Balance',
    title: 'India Bank Loan Growth (YoY)',
    forecast: '11.8%',
    previous: '11.5%',
    description:
      'Tracks year-over-year expansion in scheduled commercial bank credit across India.',
    source: 'Reserve Bank of India (RBI)',
    frequency: 'Bi-Weekly',
    history: [
      { date: 'Nov 22', actual: '11.5%', actualTone: 'positive', forecast: '11.2%', previous: '11.4%' },
    ],
  },
  {
    id: 'ev-11c',
    dateOffsetDays: 0,
    time: '16:00',
    currency: 'USD',
    flag: '🇺🇸',
    impact: 'Medium',
    category: 'Manufacturing / PMI',
    title: 'Industrial Production (MoM)',
    forecast: '0.2%',
    previous: '-0.3%',
    description:
      'Measures the change in the total inflation-adjusted value of output produced by manufacturers, mines, and utilities.',
    source: 'Federal Reserve Board',
    frequency: 'Monthly',
    history: [
      { date: 'Nov 15', actual: '-0.3%', actualTone: 'negative', forecast: '-0.2%', previous: '-0.5%' },
    ],
  },
  {
    id: 'ev-11d',
    dateOffsetDays: 0,
    time: '16:30',
    currency: 'INR',
    flag: '🇮🇳',
    impact: 'Low',
    category: 'GDP / Growth',
    title: 'India Deposit Growth (YoY)',
    forecast: '11.2%',
    previous: '11.1%',
    description:
      'Year-over-year growth in aggregate deposits held by Indian scheduled commercial banks.',
    source: 'Reserve Bank of India (RBI)',
    frequency: 'Bi-Weekly',
    history: [],
  },
  {
    id: 'ev-11e',
    dateOffsetDays: 0,
    time: '17:30',
    currency: 'GBP',
    flag: '🇬🇧',
    impact: 'Medium',
    category: 'Manufacturing / PMI',
    title: 'UK S&P Global Manufacturing PMI',
    forecast: '48.2',
    previous: '48.0',
    description:
      'Diffusion index tracking purchasing managers sentiment across UK manufacturing firms.',
    source: 'S&P Global / CIPS',
    frequency: 'Monthly',
    history: [],
  },
  {
    id: 'ev-11f',
    dateOffsetDays: 0,
    time: '18:30',
    currency: 'USD',
    flag: '🇺🇸',
    impact: 'Low',
    category: 'Consumer Confidence',
    title: 'Business Inventories (MoM)',
    forecast: '0.1%',
    previous: '0.1%',
    description:
      'Change in the total value of goods held in inventory by manufacturers, wholesalers, and retailers.',
    source: 'US Census Bureau',
    frequency: 'Monthly',
    history: [],
  },
  {
    id: 'ev-11g',
    dateOffsetDays: 0,
    time: '19:00',
    currency: 'USD',
    flag: '🇺🇸',
    impact: 'High',
    category: 'Speech / Testimony',
    title: 'Fed Chair Press Conference',
    description:
      'Federal Reserve Chair discusses the economic outlook, inflation trajectory, and interest rate path.',
    source: 'Federal Reserve Board',
    frequency: 'Scheduled',
    history: [],
  },
  {
    id: 'ev-12',
    dateOffsetDays: 1,
    time: '09:30',
    currency: 'INR',
    flag: '🇮🇳',
    impact: 'Medium',
    category: 'Trade Balance',
    title: 'India Trade Balance (USD)',
    forecast: '-24.2B',
    previous: '-27.1B',
    description:
      'Difference in value between India’s exported and imported merchandise goods over the month.',
    source: 'Ministry of Commerce & Industry',
    frequency: 'Monthly',
    history: [
      { date: 'Nov 15', actual: '-27.1B', actualTone: 'negative', forecast: '-23.5B', previous: '-20.8B' },
    ],
  },
  {
    id: 'ev-13',
    dateOffsetDays: 1,
    time: '13:30',
    currency: 'EUR',
    flag: '🇪🇺',
    impact: 'High',
    category: 'Central Bank / Rate Decision',
    title: 'ECB Deposit Facility Rate',
    forecast: '3.00%',
    previous: '3.25%',
    description:
      'European Central Bank benchmark interest rate decision governing Eurozone monetary policy.',
    source: 'European Central Bank',
    frequency: '6 Weeks',
    history: [
      { date: 'Oct 17', actual: '3.25%', actualTone: 'neutral', forecast: '3.25%', previous: '3.50%' },
    ],
  },
  {
    id: 'ev-14',
    dateOffsetDays: 2,
    time: '19:00',
    currency: 'USD',
    flag: '🇺🇸',
    impact: 'High',
    category: 'Jobs / Employment',
    title: 'Nonfarm Payrolls',
    forecast: '185K',
    previous: '227K',
    description:
      'Measures the change in the number of employed people during the previous month, excluding the farming industry.',
    source: 'US Bureau of Labor Statistics',
    frequency: 'Monthly',
    history: [
      { date: 'Nov 01', actual: '227K', actualTone: 'positive', forecast: '200K', previous: '36K' },
    ],
  },
  {
    id: 'ev-15',
    dateOffsetDays: 3,
    time: '10:30',
    currency: 'INR',
    flag: '🇮🇳',
    impact: 'Medium',
    category: 'GDP / Growth',
    title: 'India FX Reserves (USD)',
    forecast: '658.4B',
    previous: '656.6B',
    description:
      'Weekly foreign exchange reserves held by the Reserve Bank of India.',
    source: 'Reserve Bank of India (RBI)',
    frequency: 'Weekly',
    history: [
      { date: 'Nov 29', actual: '656.6B', actualTone: 'positive', forecast: '655.0B', previous: '654.2B' },
    ],
  },
  {
    id: 'ev-16',
    dateOffsetDays: -1,
    time: '14:00',
    currency: 'CAD',
    flag: '🇨🇦',
    impact: 'Low',
    category: 'Consumer Confidence',
    title: 'Building Permits (MoM)',
    actual: '3.1%',
    actualTone: 'positive',
    forecast: '1.8%',
    previous: '-2.2%',
    description:
      'Measures the change in the total value of new building permits issued by municipalities.',
    source: 'Statistics Canada',
    frequency: 'Monthly',
    history: [],
  },
  {
    id: 'ev-17',
    dateOffsetDays: 5,
    time: '11:00',
    currency: 'CHF',
    flag: '🇨🇭',
    impact: 'Medium',
    category: 'Elections / Political events',
    title: 'Swiss Federal Parliamentary Session',
    description:
      'Scheduled fiscal policy and banking regulation debate in Bern.',
    source: 'Swiss Federal Chancellery',
    frequency: 'Quarterly',
    history: [],
  },
];

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseCalendarDateLabel(label: string): Date | null {
  const cleaned = label.replace(/^[A-Za-z]+,\s*/, '').trim();
  const parsed = new Date(cleaned);
  if (Number.isNaN(parsed.getTime())) return null;
  return startOfDay(parsed);
}

function impactDotClass(impact: ImpactLevel): string {
  if (impact === 'High') return 'bg-rose-500';
  if (impact === 'Medium') return 'bg-amber-400';
  return 'bg-zinc-300 dark:bg-zinc-600';
}

function getCalendarEventSummary(event: string, unit: string): string {
  const e = event.toLowerCase();
  if (e.includes('cash reserve ratio') || e.includes('crr')) {
    return 'Percentage of total bank deposits that commercial banks must hold as reserves with the RBI. Higher CRR drains banking liquidity and can tighten credit growth; lower CRR boosts liquidity.';
  }
  if (e.includes('rbi policy rate') || e.includes('repo rate')) {
    return 'The benchmark interest rate at which the Reserve Bank of India lends short-term funds to commercial banks. Rate changes directly impact borrowing costs, Nifty Bank, and bond yields.';
  }
  if (e.includes('fx reserves') || e.includes('foreign exchange')) {
    return 'Total foreign currency assets, gold, and SDRs held by the central bank. Strong reserves cushion the Rupee against external volatility and import shocks.';
  }
  if (e.includes('e-way bills')) {
    return 'Tracks electronic permits generated for inter-state and intra-state goods movement under GST. Rising volume signals healthy domestic freight, manufacturing, and consumption activity.';
  }
  if (e.includes('state government receipts')) {
    return 'Measures tax and non-tax revenue collected by Indian state governments. Stronger receipts indicate resilient regional economic activity and healthier fiscal balances.';
  }
  if (e.includes('state government expenditure')) {
    return 'Tracks capital and revenue spending by Indian state governments. Higher outlays typically support infrastructure, rural demand, and construction sectors.';
  }
  if (e.includes('2w sales') || e.includes('two wheeler')) {
    return 'Measures year-over-year retail/wholesale two-wheeler auto sales. Serves as a high-frequency proxy for rural and semi-urban household discretionary demand.';
  }
  if (e.includes('passenger vehicle')) {
    return 'Tracks domestic passenger car and SUV sales growth. Reflects urban consumer confidence, auto financing conditions, and discretionary spending.';
  }
  if (e.includes('tractor sales')) {
    return 'Measures agricultural tractor sales growth across India. A key bellwether for farm income, monsoon sentiment, and rural economic health.';
  }
  if (e.includes('coal')) {
    return 'Tracks domestic coal output and dispatch volumes to power plants and industry. Higher growth points to rising electricity demand and industrial activity.';
  }
  if (e.includes('mutual fund equity inflows')) {
    return 'Net monthly capital flowing into domestic equity mutual funds from retail and institutional investors. Sustained inflows provide structural liquidity support to Indian equities.';
  }
  if (e.includes('insurance premium')) {
    return 'Tracks growth in new business premiums collected by insurers. Reflects household financial savings trends and sector revenue momentum.';
  }
  if (e.includes('cargo traffic')) {
    return 'Measures cargo volume handled across major ports. Acts as a real-time barometer for India’s export-import trade and industrial supply chains.';
  }
  if (e.includes('tenders awarded')) {
    return 'Tracks cumulative value of government and infrastructure project tenders awarded. Accelerating awards signal future order-book visibility for EPC and capital goods companies.';
  }
  if (e.includes('cpi') || e.includes('inflation')) {
    return 'Measures the rate of price increases for a basket of consumer goods and services. Hotter-than-expected readings can delay rate cuts and pressure rate-sensitive equities.';
  }
  if (e.includes('industrial production') || e.includes('iip')) {
    return 'Tracks output growth across manufacturing, mining, and electricity sectors. Stronger readings signal expanding industrial momentum.';
  }
  if (e.includes('pmi')) {
    return 'Survey-based diffusion index measuring purchasing managers’ activity in manufacturing or services. Readings above 50 indicate expansion, while below 50 signal contraction.';
  }
  if (e.includes('gdp')) {
    return 'Measures the total inflation-adjusted value of goods and services produced in the economy. The broadest gauge of macroeconomic growth and corporate earnings backdrop.';
  }
  return `${event} measures key macroeconomic activity${unit ? ` (${unit})` : ''}. Traders compare the actual release against the prior reading to gauge growth, liquidity, and policy expectations.`;
}

export default function NewsView({ projectId }: { projectId: string }) {
  const { user } = useAuth();
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [selectedDate, setSelectedDate] = useState<Date>(() => startOfDay(new Date()));
  const [datePreset, setDatePreset] = useState<DatePreset>('Today');
  const [datePopoverOpen, setDatePopoverOpen] = useState(false);

  const [selectedCurrencies, setSelectedCurrencies] = useState<string[]>([
    'INR',
    'USD',
    'EUR',
    'GBP',
    'CAD',
    'CHF',
    'KRW',
    'BRL',
  ]);
  const [selectedImpacts, setSelectedImpacts] = useState<ImpactLevel[]>(['High', 'Medium', 'Low']);
  const [selectedCategories, setSelectedCategories] = useState<NewsCategory[]>([...ALL_CATEGORIES]);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({ 'ev-7': true });

  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const [blockHighImpact, setBlockHighImpact] = useState(false);
  const [blockWindowMinutes, setBlockWindowMinutes] = useState(15);
  const [alertIds, setAlertIds] = useState<Record<string, boolean>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = localStorage.getItem('zed_news_confirmed_alerts_v1');
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });
  const [pendingAlertRow, setPendingAlertRow] = useState<{
    id: string;
    dateGroup: string;
    event: string;
    importance: ImpactLevel;
    previous: string;
    actual: string;
    unit: string;
  } | null>(null);
  const [alertSending, setAlertSending] = useState(false);
  const [alertDialogStep, setAlertDialogStep] = useState<'step1' | 'step2' | 'remove'>('step1');
  const [calFilterOpen, setCalFilterOpen] = useState(false);
  const [calRangeOpen, setCalRangeOpen] = useState(false);
  const [calDateRange, setCalDateRange] = useState<{ from?: Date; to?: Date } | undefined>(undefined);
  const [calendarRows, setCalendarRows] = useState<
    Array<{
      id: string;
      dateGroup: string;
      event: string;
      importance: ImpactLevel;
      coverage?: 'india' | 'global';
      country?: string;
      previous: string;
      actual: string;
      actualTone?: 'positive' | 'negative' | 'neutral';
      unit: string;
      upcoming?: boolean;
    }>
  >(INDIA_CALENDAR_ROWS.map((r) => ({ ...r, coverage: 'india' as const, country: 'IN' })));
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [calImpacts, setCalImpacts] = useState<ImpactLevel[]>(['High', 'Medium']);
  const [calCoverage, setCalCoverage] = useState<'india' | 'us' | 'global' | 'all'>('india');
  const [scanxCategory, setScanxCategory] = useState<string>('latest-news');
  const [scanxArticles, setScanxArticles] = useState<ScanxArticle[]>([]);
  const [scanxLoading, setScanxLoading] = useState(false);
  const [symbolQuery, setSymbolQuery] = useState('');
  const [stockSearchOpen, setStockSearchOpen] = useState(false);
  const [listCatOpen, setListCatOpen] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [nowTime, setNowTime] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNowTime(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && viewMode === 'list') {
        e.preventDefault();
        setStockSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewMode]);

  useEffect(() => {
    let active = true;
    setCalendarLoading(true);
    fetch('/api/news/calendar')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.entries?.length) return;
        setCalendarRows(data.entries);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setCalendarLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshTick]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setScanxLoading(true);
      const q = symbolQuery.trim();
      const url = `/api/news/scanx?category=${encodeURIComponent(scanxCategory)}${q ? `&symbol=${encodeURIComponent(q)}` : ''}`;
      fetch(url)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!active || !data?.articles) return;
          setScanxArticles(data.articles);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setScanxLoading(false);
        });
    }, symbolQuery.trim() ? 300 : 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [scanxCategory, symbolQuery, refreshTick]);

  const today = useMemo(() => startOfDay(nowTime), [nowTime]);

  const resolvedEvents = useMemo(() => {
    return ECONOMIC_EVENTS.map((ev) => {
      const eventDate = addDays(today, ev.dateOffsetDays);
      return {
        ...ev,
        eventDate,
        dateKey: toDateKey(eventDate),
      };
    });
  }, [today, refreshTick]);

  const filteredEvents = useMemo(() => {
    const targetKey = toDateKey(selectedDate);
    return resolvedEvents.filter((ev) => {
      if (selectedCurrencies.length > 0 && !selectedCurrencies.includes(ev.currency)) {
        return false;
      }
      if (selectedImpacts.length > 0 && !selectedImpacts.includes(ev.impact)) {
        return false;
      }
      if (selectedCategories.length > 0 && !selectedCategories.includes(ev.category)) {
        return false;
      }

      if (viewMode === 'calendar') {
        return ev.dateKey === targetKey;
      }

      if (datePreset === 'Today' || datePreset === 'Tomorrow') {
        return ev.dateKey === targetKey;
      }
      if (datePreset === 'Up Next') {
        return ev.eventDate >= today;
      }
      if (datePreset === 'This week') {
        const end = addDays(today, 6);
        return ev.eventDate >= today && ev.eventDate <= end;
      }
      if (datePreset === 'Next week') {
        const start = addDays(today, 7);
        const end = addDays(today, 13);
        return ev.eventDate >= start && ev.eventDate <= end;
      }
      if (datePreset === 'This month') {
        return (
          ev.eventDate.getFullYear() === today.getFullYear() &&
          ev.eventDate.getMonth() === today.getMonth()
        );
      }
      if (datePreset === 'Next month') {
        const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
        return (
          ev.eventDate.getFullYear() === nextMonth.getFullYear() &&
          ev.eventDate.getMonth() === nextMonth.getMonth()
        );
      }
      return ev.dateKey === targetKey;
    });
  }, [
    resolvedEvents,
    selectedCurrencies,
    selectedImpacts,
    selectedCategories,
    selectedDate,
    datePreset,
    viewMode,
    today,
  ]);

  const eventDatesSet = useMemo(() => {
    const set = new Set<string>();
    for (const ev of resolvedEvents) {
      if (
        (selectedCurrencies.length === 0 || selectedCurrencies.includes(ev.currency)) &&
        (selectedImpacts.length === 0 || selectedImpacts.includes(ev.impact)) &&
        (selectedCategories.length === 0 || selectedCategories.includes(ev.category))
      ) {
        set.add(ev.dateKey);
      }
    }
    return set;
  }, [resolvedEvents, selectedCurrencies, selectedImpacts, selectedCategories]);

  const groupedEvents = useMemo(() => {
    const map = new Map<string, typeof filteredEvents>();
    for (const ev of filteredEvents) {
      const list = map.get(ev.dateKey) || [];
      list.push(ev);
      map.set(ev.dateKey, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredEvents]);

  const currentClockStr = useMemo(() => {
    const hh = String(nowTime.getHours()).padStart(2, '0');
    const mm = String(nowTime.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }, [nowTime]);

  const handleResetAll = () => {
    setSelectedDate(today);
    setDatePreset('Today');
    setSelectedCurrencies(['INR', 'USD', 'EUR', 'GBP', 'CAD', 'CHF', 'KRW', 'BRL']);
    setSelectedImpacts([...ALL_IMPACTS]);
    setSelectedCategories([...ALL_CATEGORIES]);
  };

  const handlePresetClick = (preset: DatePreset) => {
    setDatePreset(preset);
    if (preset === 'Today') setSelectedDate(today);
    else if (preset === 'Tomorrow') setSelectedDate(addDays(today, 1));
    else if (preset === 'Next week') setSelectedDate(addDays(today, 7));
    else setSelectedDate(today);
  };

  const toggleCurrency = (code: string) => {
    setSelectedCurrencies((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  };

  const toggleImpact = (impact: ImpactLevel) => {
    setSelectedImpacts((prev) =>
      prev.includes(impact) ? prev.filter((i) => i !== impact) : [...prev, impact],
    );
  };

  const toggleCategory = (cat: NewsCategory) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    );
  };

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const stepDay = (delta: number) => {
    setDatePreset('Today');
    setSelectedDate((prev) => addDays(prev, delta));
  };

  const dateHeading = useMemo(() => {
    if (viewMode === 'list' && datePreset !== 'Today' && datePreset !== 'Tomorrow') {
      return datePreset;
    }
    const key = toDateKey(selectedDate);
    if (key === toDateKey(today)) return 'Today';
    if (key === toDateKey(addDays(today, 1))) return 'Tomorrow';
    return selectedDate.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }, [selectedDate, today, viewMode, datePreset]);

  const unselectedCurrencies = ALL_CURRENCIES.filter(
    (c) => !selectedCurrencies.includes(c.code),
  );

  return (
    <div
      data-project-id={projectId}
      className="flex h-full w-full flex-col overflow-hidden bg-background text-foreground"
    >
      {/* Top Header */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-card/50 px-3 py-2 sm:px-6 font-sans">
        <div className="flex items-center gap-3">
          <SidebarToggle />
        </div>

        <div className="flex items-center gap-2">
          {/* Two View Mode Buttons: List & Calendar */}
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted/40 p-0.5">
            <Button
              type="button"
              size="sm"
              variant={viewMode === 'list' ? 'default' : 'ghost'}
              onClick={() => setViewMode('list')}
              className={cn(
                'h-7 gap-1.5 rounded-md px-2.5 text-xs font-medium cursor-pointer font-sans',
                viewMode === 'list'
                  ? 'shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <ListIcon className="size-3.5" />
              <span>List</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={viewMode === 'calendar' ? 'default' : 'ghost'}
              onClick={() => setViewMode('calendar')}
              className={cn(
                'h-7 gap-1.5 rounded-md px-2.5 text-xs font-medium cursor-pointer font-sans',
                viewMode === 'calendar'
                  ? 'shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <CalendarIcon className="size-3.5" />
              <span>Calendar</span>
            </Button>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setBlockDialogOpen(true)}
            className="h-8 gap-1.5 text-xs font-medium cursor-pointer font-sans"
          >
            <Lock className="size-3.5" />
            <span className="hidden sm:inline">Block Trading Settings</span>
            {blockHighImpact && (
              <Badge variant="secondary" className="ml-0.5 h-4 px-1 text-[10px]">
                ON
              </Badge>
            )}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => setRefreshTick((t) => t + 1)}
            aria-label="Refresh economic news"
            className="size-8 cursor-pointer"
          >
            <RefreshCw className="size-3.5" />
          </Button>
        </div>
      </header>

      {/* Full-Screen Unified News Table (List & Calendar modes) */}
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-2 sm:p-4 lg:px-6 font-sans">
        {viewMode === 'list' ? (
          /* ========================= LIST MODE (Left Filters Sidebar + Full-Height Kortix Table) ========================= */
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden lg:flex-row font-sans">
            {/* Left Filters Sidebar: Search Pill + Visible Categories */}
            <Card className="flex w-full shrink-0 flex-col overflow-hidden border-border/70 p-0 lg:w-[264px] lg:self-start">
              <div className="max-h-[340px] overflow-y-auto lg:max-h-[calc(100dvh-76px)]">
                <div className="flex flex-col gap-3.5 p-3.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-foreground">Filters</h2>
                    {(scanxCategory !== 'latest-news' || symbolQuery) && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => {
                          setScanxCategory('latest-news');
                          setSymbolQuery('');
                        }}
                        className="h-6 px-2 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        Reset All
                      </Button>
                    )}
                  </div>

                  {/* Curved Pill Stock Search with Inline Small Dropdown */}
                  <Popover open={stockSearchOpen} onOpenChange={setStockSearchOpen}>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        className="inline-flex h-8 w-full items-center justify-between gap-2 rounded-full border border-border bg-muted/40 px-3 text-xs text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground cursor-pointer"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <Search className="size-3.5 shrink-0" />
                          <span className="truncate">
                            {symbolQuery ? symbolQuery.toUpperCase() : 'Search stocks…'}
                          </span>
                        </span>
                        {symbolQuery ? (
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSymbolQuery('');
                            }}
                            className="rounded-full p-0.5 hover:bg-background"
                          >
                            <X className="size-3" />
                          </span>
                        ) : (
                          <kbd className="rounded-full border border-border/70 bg-background px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                            ⌘K
                          </kbd>
                        )}
                      </button>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-[340px] p-0 font-sans">
                      <div className="flex items-center gap-2 border-b border-border/60 px-3 py-2">
                        <Search className="size-3.5 shrink-0 text-muted-foreground" />
                        <Input
                          value={symbolQuery}
                          onChange={(e) => setSymbolQuery(e.target.value)}
                          placeholder="Search stocks, symbols…"
                          autoFocus
                          className="h-7 border-0 bg-transparent px-0 text-xs shadow-none focus-visible:ring-0"
                        />
                        {symbolQuery && (
                          <button
                            type="button"
                            onClick={() => setSymbolQuery('')}
                            className="text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            <X className="size-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="max-h-[280px] overflow-y-auto p-1.5">
                        {(() => {
                          const mergedMap = new Map<string, { symbol: string; name: string; logoid?: string | null }>();
                          for (const s of POPULAR_STOCKS) mergedMap.set(s.symbol, s);
                          for (const s of indianStocksSvg as Array<{ symbol: string; name: string; logoid: string | null }>) {
                            if (s.symbol && !mergedMap.has(s.symbol)) {
                              mergedMap.set(s.symbol, s);
                            }
                          }
                          for (const a of scanxArticles) {
                            if (a.symbol && !mergedMap.has(a.symbol)) {
                              mergedMap.set(a.symbol, {
                                symbol: a.symbol,
                                name: a.companyName || a.symbol,
                              });
                            }
                          }
                          const q = symbolQuery.trim().toLowerCase();
                          const stockList = Array.from(mergedMap.values())
                            .filter(
                              (s) =>
                                !q ||
                                s.symbol.toLowerCase().includes(q) ||
                                s.name.toLowerCase().includes(q),
                            )
                            .slice(0, 60);
                          if (stockList.length === 0) {
                            return (
                              <div className="py-6 text-center text-xs text-muted-foreground">
                                Press Enter or keep typing to filter &quot;{symbolQuery}&quot;
                              </div>
                            );
                          }
                          return stockList.map((s) => (
                            <button
                              key={s.symbol}
                              type="button"
                              onClick={() => {
                                setSymbolQuery(s.symbol);
                                setStockSearchOpen(false);
                              }}
                              className={cn(
                                'flex w-full items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-left text-xs transition-colors hover:bg-muted/70 cursor-pointer',
                                symbolQuery.toUpperCase() === s.symbol && 'bg-muted',
                              )}
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <StockSymbolIcon symbol={s.symbol} logoid={s.logoid ?? undefined} size="sm" />
                                <div className="min-w-0">
                                  <div className="font-semibold text-foreground">{s.symbol}</div>
                                  <div className="truncate text-[11px] text-muted-foreground">
                                    {s.name}
                                  </div>
                                </div>
                              </div>
                              <Badge variant="outline" className="shrink-0 text-[10px]">
                                NSE
                              </Badge>
                            </button>
                          ));
                        })()}
                      </div>
                    </PopoverContent>
                  </Popover>

                  <Separator />

                  {/* Visible Categories List (like reference image) */}
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-semibold text-foreground">Categories</span>
                    <div className="flex flex-col gap-1">
                      {SCANX_CATEGORIES.map((cat) => {
                        const active = scanxCategory === cat.id;
                        return (
                          <label
                            key={cat.id}
                            onClick={() => setScanxCategory(cat.id)}
                            className={cn(
                              'flex cursor-pointer items-center justify-between rounded-md px-2 py-1.5 text-xs transition-colors',
                              active
                                ? 'bg-muted font-semibold text-foreground'
                                : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground',
                            )}
                          >
                            <span className="flex items-center gap-2">
                              <Checkbox
                                checked={active}
                                onCheckedChange={() => setScanxCategory(cat.id)}
                              />
                              <span>{cat.label}</span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </Card>

            {/* Right News Table */}
            <div className="min-h-0 flex-1 overflow-auto">
              <Table className="font-sans">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="h-11 w-[48px] px-4" />
                    <TableHead className="h-11 w-[190px] px-4 text-xs font-medium text-muted-foreground">
                      Symbol
                    </TableHead>
                    <TableHead className="h-11 px-4 text-xs font-medium text-muted-foreground">
                      Headline
                    </TableHead>
                    <TableHead className="h-11 w-[160px] px-4 text-right text-xs font-medium text-muted-foreground">
                      Sector
                    </TableHead>
                    <TableHead className="h-11 w-[140px] px-5 text-right text-xs font-medium text-muted-foreground">
                      Published (IST)
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {scanxLoading ? (
                    Array.from({ length: 7 }).map((_, idx) => (
                      <TableRow key={`sk-${idx}`} className="border-b-0">
                        <TableCell className="py-3.5 px-4">
                          <Skeleton className="size-5 rounded-md py-0" />
                        </TableCell>
                        <TableCell className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <Skeleton className="size-6 rounded-full py-0" />
                            <Skeleton className="h-5 w-20 py-0" />
                          </div>
                        </TableCell>
                        <TableCell className="py-3.5 px-4">
                          <Skeleton className="h-4 w-3/4 py-0" />
                        </TableCell>
                        <TableCell className="py-3.5 px-4">
                          <Skeleton className="ml-auto h-4 w-24 py-0" />
                        </TableCell>
                        <TableCell className="py-3.5 px-5">
                          <Skeleton className="ml-auto h-4 w-20 py-0" />
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    (() => {
                      const q = symbolQuery.trim().toLowerCase();
                      const visible = scanxArticles.filter((a) => {
                        if (!q) return true;
                        return (
                          a.symbol.toLowerCase().includes(q) ||
                          a.companyName.toLowerCase().includes(q) ||
                          a.title.toLowerCase().includes(q) ||
                          a.sector.toLowerCase().includes(q)
                        );
                      });

                      if (visible.length === 0) {
                        return (
                          <TableRow>
                            <TableCell colSpan={5} className="py-16 text-center text-sm text-muted-foreground">
                              No news articles match {q ? `"${symbolQuery}"` : 'this category'}.
                            </TableCell>
                          </TableRow>
                        );
                      }

                      return visible.map((article) => {
                        const isExpanded = !!expandedIds[`sx-${article.id}`];
                        const pubStr = article.pubdate
                          ? new Date(article.pubdate).toLocaleString('en-IN', {
                              timeZone: 'Asia/Kolkata',
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : 'Recent';

                        return (
                          <React.Fragment key={article.id}>
                            <TableRow
                              onClick={() => toggleExpanded(`sx-${article.id}`)}
                              className={cn(
                                'border-b-0 cursor-pointer text-[13px] transition-colors font-sans',
                                isExpanded
                                  ? 'bg-muted/65 hover:bg-muted/70 dark:bg-muted/45'
                                  : 'hover:bg-muted/30',
                              )}
                            >
                              <TableCell className="w-[48px] py-3.5 px-4">
                                <span
                                  className={cn(
                                    'inline-flex size-5 items-center justify-center rounded-md transition-colors',
                                    isExpanded
                                      ? 'bg-foreground/10 text-foreground'
                                      : 'text-muted-foreground',
                                  )}
                                >
                                  {isExpanded ? (
                                    <Minus className="size-3.5" />
                                  ) : (
                                    <Plus className="size-3.5" />
                                  )}
                                </span>
                              </TableCell>

                              <TableCell className="py-3.5 px-4">
                                {article.symbol ? (
                                  <div className="flex items-center gap-2.5 max-w-[175px]">
                                    <StockSymbolIcon symbol={article.symbol} size="sm" />
                                    <Badge variant="secondary" className="max-w-[130px] truncate px-2 py-0.5">
                                      {article.symbol}
                                    </Badge>
                                  </div>
                                ) : (
                                  <span className="text-xs text-muted-foreground">—</span>
                                )}
                              </TableCell>

                              <TableCell className="py-3.5 px-4 font-medium tracking-tight text-foreground font-sans">
                                <span className="line-clamp-2 whitespace-normal">{article.title}</span>
                              </TableCell>

                              <TableCell className="py-3.5 px-4 text-right text-xs text-muted-foreground">
                                {article.sector || article.marketCap || 'Market'}
                              </TableCell>

                              <TableCell className="py-3.5 px-5 text-right text-xs tabular-nums text-muted-foreground whitespace-nowrap">
                                {pubStr}
                              </TableCell>
                            </TableRow>

                            {isExpanded && (
                              <TableRow className="border-b-0 bg-gradient-to-b from-muted/55 via-muted/25 to-transparent hover:bg-gradient-to-b hover:from-muted/55 hover:via-muted/25 hover:to-transparent dark:from-muted/40 dark:via-muted/15 dark:to-transparent font-sans">
                                <TableCell colSpan={5} className="p-0">
                                  <div className="flex flex-col gap-4 border-t border-border/40 py-4 pl-[56px] pr-5 md:flex-row md:items-start md:justify-between">
                                    <div className="flex max-w-2xl flex-1 flex-col gap-1">
                                      <span className="text-[11px] font-semibold uppercase tracking-wider text-foreground/75">
                                        Summary
                                      </span>
                                      <p className="text-[13px] leading-relaxed text-muted-foreground whitespace-normal font-sans">
                                        {article.summary || article.title}
                                      </p>
                                    </div>

                                    <div className="flex shrink-0 flex-col items-end gap-2.5">
                                      {(article.companyName || article.marketCap) && (
                                        <div className="flex w-fit flex-wrap items-center divide-x divide-border/60 rounded-lg border border-border/70 bg-background/85 text-xs shadow-2xs backdrop-blur-xs">
                                          {article.companyName && (
                                            <div className="flex flex-col gap-0.5 px-4 py-2">
                                              <span className="text-[11px] font-medium text-muted-foreground">
                                                Company
                                              </span>
                                              <span className="font-medium text-foreground">
                                                {article.companyName}
                                              </span>
                                            </div>
                                          )}
                                          {article.marketCap && (
                                            <div className="flex flex-col gap-0.5 px-4 py-2">
                                              <span className="text-[11px] font-medium text-muted-foreground">
                                                Market Cap
                                              </span>
                                              <span className="font-medium text-foreground">
                                                {article.marketCap}
                                              </span>
                                            </div>
                                          )}
                                        </div>
                                      )}

                                      <Button
                                        asChild
                                        variant="outline"
                                        size="sm"
                                        className="h-8 gap-1.5 text-xs cursor-pointer"
                                      >
                                        <a href={article.url} target="_blank" rel="noopener noreferrer">
                                          <span>Read Full Story</span>
                                          <ExternalLink className="size-3.5" />
                                        </a>
                                      </Button>
                                    </div>
                                  </div>
                                </TableCell>
                              </TableRow>
                            )}
                          </React.Fragment>
                        );
                      });
                    })()
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        ) : (
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden font-sans">
              {/* Right-Aligned Compact Filter Popover + Date Range Calendar Icon */}
              {(() => {
                const parsedDates = calendarRows
                  .map((r) => parseCalendarDateLabel(r.dateGroup))
                  .filter((d): d is Date => d !== null)
                  .sort((a, b) => a.getTime() - b.getTime());
                const minNewsDate = parsedDates[0];
                const maxNewsDate = parsedDates[parsedDates.length - 1];
                const activeFilterCount =
                  (calImpacts.length < 3 ? 1 : 0) +
                  (calCoverage !== 'india' ? 1 : 0) +
                  (calDateRange?.from ? 1 : 0);

                return (
                  <div className="flex shrink-0 items-center justify-end gap-2">
                    {calendarLoading && (
                      <span className="mr-auto text-[11px] text-muted-foreground">Syncing…</span>
                    )}
                    <div className="flex items-center gap-2">
                      <Popover open={calFilterOpen} onOpenChange={setCalFilterOpen}>
                        <PopoverTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1.5 text-xs font-medium cursor-pointer"
                          >
                            <FunnelIcon className="size-3.5 text-muted-foreground" />
                            <span>Filters</span>
                            {activeFilterCount > 0 && (
                              <Badge variant="secondary" className="ml-0.5 h-4 px-1 text-[10px]">
                                {activeFilterCount}
                              </Badge>
                            )}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent align="start" className="w-64 p-3 font-sans">
                          <div className="flex flex-col gap-3">
                            <div className="flex flex-col gap-2">
                              <span className="text-xs font-semibold text-foreground">
                                Importance
                              </span>
                              <div className="flex flex-col gap-1.5">
                                {(['High', 'Medium', 'Low'] as ImpactLevel[]).map((imp) => {
                                  const checked = calImpacts.includes(imp);
                                  return (
                                    <label
                                      key={imp}
                                      className="flex cursor-pointer items-center gap-2 text-xs text-foreground"
                                    >
                                      <Checkbox
                                        checked={checked}
                                        onCheckedChange={() =>
                                          setCalImpacts((prev) =>
                                            prev.includes(imp)
                                              ? prev.filter((x) => x !== imp)
                                              : [...prev, imp],
                                          )
                                        }
                                      />
                                      <span>{imp}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>

                            <Separator />

                            <div className="flex flex-col gap-2">
                              <span className="text-xs font-semibold text-foreground">
                                Region
                              </span>
                              <div className="grid grid-cols-2 gap-1.5">
                                {(
                                  [
                                    { id: 'india', label: 'India' },
                                    { id: 'us', label: 'US' },
                                    { id: 'global', label: 'Global' },
                                    { id: 'all', label: 'All' },
                                  ] as const
                                ).map((cov) => (
                                  <Button
                                    key={cov.id}
                                    type="button"
                                    size="xs"
                                    variant={calCoverage === cov.id ? 'default' : 'outline'}
                                    onClick={() => setCalCoverage(cov.id)}
                                    className="h-7 justify-start px-2.5 text-xs cursor-pointer"
                                  >
                                    {cov.label}
                                  </Button>
                                ))}
                              </div>
                            </div>
                          </div>
                        </PopoverContent>
                      </Popover>

                      {/* Calendar Range Picker Icon Button (2 dates clamped to news bounds) */}
                      <Popover open={calRangeOpen} onOpenChange={setCalRangeOpen}>
                        <PopoverTrigger asChild>
                          <Button
                            type="button"
                            variant={calDateRange?.from ? 'default' : 'outline'}
                            size="sm"
                            aria-label="Filter calendar by date range"
                            className="h-8 gap-1.5 text-xs font-medium cursor-pointer"
                          >
                            <CalendarIcon className="size-3.5" />
                            {calDateRange?.from ? (
                              <span>
                                {calDateRange.from.toLocaleDateString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                })}
                                {calDateRange.to
                                  ? ` – ${calDateRange.to.toLocaleDateString('en-IN', {
                                      day: '2-digit',
                                      month: 'short',
                                    })}`
                                  : ''}
                              </span>
                            ) : null}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent align="start" className="w-auto p-0 font-sans">
                          <Calendar
                            mode="range"
                            selected={calDateRange as any}
                            defaultMonth={minNewsDate || new Date()}
                            disabled={(date) => {
                              const d = startOfDay(date).getTime();
                              if (minNewsDate && d < minNewsDate.getTime()) return true;
                              if (maxNewsDate && d > maxNewsDate.getTime()) return true;
                              return false;
                            }}
                            onSelect={(range: { from?: Date; to?: Date } | undefined) => {
                              setCalDateRange(range);
                            }}
                            numberOfMonths={1}
                          />
                          <div className="flex items-center justify-between border-t border-border/60 px-3 py-2 text-[11px] text-muted-foreground">
                            <span>
                              {minNewsDate && maxNewsDate
                                ? `${minNewsDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} – ${maxNewsDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}`
                                : 'Select 2 dates'}
                            </span>
                            {calDateRange?.from && (
                              <button
                                type="button"
                                onClick={() => setCalDateRange(undefined)}
                                className="font-medium text-foreground hover:underline cursor-pointer"
                              >
                                Clear
                              </button>
                            )}
                          </div>
                        </PopoverContent>
                      </Popover>
                    </div>

                    {calendarLoading && (
                      <span className="text-[11px] text-muted-foreground">Syncing…</span>
                    )}
                  </div>
                );
              })()}

              <div className="min-h-0 flex-1 overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="h-11 w-[48px] px-4 text-xs font-medium text-muted-foreground" />
                      <TableHead className="h-11 px-4 text-xs font-medium text-muted-foreground">
                        Event
                      </TableHead>
                      <TableHead className="h-11 w-[150px] px-4 text-center text-xs font-medium text-muted-foreground">
                        Importance
                      </TableHead>
                      <TableHead className="h-11 w-[120px] px-4 text-right text-xs font-medium text-muted-foreground">
                        Previous
                      </TableHead>
                      <TableHead className="h-11 w-[120px] px-4 text-right text-xs font-medium text-muted-foreground">
                        Actual
                      </TableHead>
                      <TableHead className="h-11 w-[110px] px-5 text-right text-xs font-medium text-muted-foreground">
                        Unit
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(() => {
                      const visibleRows = calendarRows.filter((row) => {
                        if (calImpacts.length > 0 && !calImpacts.includes(row.importance)) {
                          return false;
                        }
                        if (calDateRange?.from) {
                          const rowDate = parseCalendarDateLabel(row.dateGroup);
                          if (rowDate) {
                            const t = rowDate.getTime();
                            const fromT = startOfDay(calDateRange.from).getTime();
                            const toT = calDateRange.to
                              ? startOfDay(calDateRange.to).getTime()
                              : fromT;
                            if (t < fromT || t > toT) return false;
                          }
                        }
                        if (calCoverage === 'india') return row.coverage === 'india';
                        if (calCoverage === 'us') return row.country === 'US';
                        if (calCoverage === 'global') return row.coverage === 'global';
                        return true;
                      });

                      const grouped = new Map<string, typeof visibleRows>();
                      for (const row of visibleRows) {
                        const list = grouped.get(row.dateGroup) || [];
                        list.push(row);
                        grouped.set(row.dateGroup, list);
                      }

                      const entries = Array.from(grouped.entries());
                      if (entries.length === 0) {
                        return (
                          <TableRow>
                            <TableCell
                              colSpan={6}
                              className="py-16 text-center text-sm text-muted-foreground"
                            >
                              No calendar events match the selected filters.
                            </TableCell>
                          </TableRow>
                        );
                      }

                      let nowLineRendered = false;
                      return entries.map(([dateLabel, rows], groupIdx) => {
                        const hasUpcoming = rows.some((r) => r.upcoming);
                        const showNowDivider = !nowLineRendered && (hasUpcoming || groupIdx === entries.length - 1);
                        if (showNowDivider && hasUpcoming) nowLineRendered = true;

                        return (
                        <React.Fragment key={dateLabel}>
                          {showNowDivider && hasUpcoming && (
                            <TableRow className="border-0 hover:bg-transparent">
                              <TableCell colSpan={6} className="p-0">
                                <div className="relative flex items-center px-4 py-1">
                                  <span className="z-10 rounded-full border border-violet-300 bg-violet-50 px-2 py-0.5 text-[10px] font-mono font-semibold tabular-nums text-violet-700 dark:border-violet-700 dark:bg-violet-950 dark:text-violet-300">
                                    {currentClockStr}
                                  </span>
                                  <div className="h-[1.5px] flex-1 bg-violet-400/70" />
                                </div>
                              </TableCell>
                            </TableRow>
                          )}

                          <TableRow className="border-b border-border/80 bg-transparent hover:bg-transparent">
                            <TableCell
                              colSpan={6}
                              className="pt-5 pb-2.5 pl-4 pr-5 text-xs font-medium tracking-tight text-muted-foreground"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-foreground">{dateLabel}</span>
                                <span className="text-[11px] font-medium text-muted-foreground">
                                  {hasUpcoming ? 'Upcoming' : 'Released'}
                                </span>
                              </div>
                            </TableCell>
                          </TableRow>

                          {rows.map((row) => {
                            const hasAlert = !!alertIds[row.id];
                            const isExpanded = !!expandedIds[row.id];
                            return (
                              <React.Fragment key={row.id}>
                                <TableRow
                                  onClick={() => toggleExpanded(row.id)}
                                  className={cn(
                                    'border-b-0 cursor-pointer text-[13px] transition-colors font-sans',
                                    isExpanded
                                      ? 'bg-muted/65 hover:bg-muted/70 dark:bg-muted/45'
                                      : 'hover:bg-muted/30',
                                  )}
                                >
                                  <TableCell className="w-[48px] py-3.5 px-4">
                                    <span
                                      className={cn(
                                        'inline-flex size-5 items-center justify-center rounded-md transition-colors',
                                        isExpanded
                                          ? 'bg-foreground/10 text-foreground'
                                          : 'text-muted-foreground',
                                      )}
                                    >
                                      {isExpanded ? (
                                        <Minus className="size-3.5" />
                                      ) : (
                                        <Plus className="size-3.5" />
                                      )}
                                    </span>
                                  </TableCell>

                                  <TableCell className="py-3.5 px-4 font-medium tracking-tight text-foreground font-sans">
                                    <div className="flex items-center justify-between gap-3">
                                      <span className="truncate">{row.event}</span>
                                      {row.upcoming && (
                                        <Button
                                          type="button"
                                          variant={hasAlert ? 'secondary' : 'outline'}
                                          size="xs"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setPendingAlertRow(row);
                                            setAlertDialogStep(hasAlert ? 'remove' : 'step1');
                                          }}
                                          aria-label={
                                            hasAlert
                                              ? `Scheduled alert for ${row.event}`
                                              : `Schedule alert for ${row.event}`
                                          }
                                          className={cn(
                                            'h-7 shrink-0 gap-1.5 px-2 cursor-pointer transition-colors',
                                            hasAlert
                                              ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-300'
                                              : 'text-muted-foreground hover:text-foreground',
                                          )}
                                        >
                                          {hasAlert ? (
                                            <>
                                              <BellRingingIcon weight="fill" className="size-3.5" />
                                              <span className="text-[11px] font-medium">Scheduled</span>
                                            </>
                                          ) : (
                                            <BellIcon weight="regular" className="size-3.5" />
                                          )}
                                        </Button>
                                      )}
                                    </div>
                                  </TableCell>

                                  <TableCell className="py-3.5 px-4 text-center">
                                    <Badge
                                      variant={
                                        row.importance === 'High'
                                          ? 'destructive'
                                          : row.importance === 'Medium'
                                            ? 'warning'
                                            : 'success'
                                      }
                                      className={cn(
                                        'px-2 py-0.5 normal-case',
                                        row.importance === 'Medium' &&
                                          'bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-amber-500/25',
                                      )}
                                    >
                                      {row.importance}
                                    </Badge>
                                  </TableCell>

                                  <TableCell className="py-3.5 px-4 text-right tabular-nums text-foreground">
                                    {row.previous}
                                  </TableCell>

                                  <TableCell className="py-3.5 px-4 text-right tabular-nums font-medium">
                                    {row.actual !== '-' && row.actualTone === 'positive' ? (
                                      <Badge variant="success" className="px-2 py-0.5 normal-case">
                                        {row.actual}
                                      </Badge>
                                    ) : row.actual !== '-' && row.actualTone === 'negative' ? (
                                      <Badge variant="destructive" className="px-2 py-0.5 normal-case">
                                        {row.actual}
                                      </Badge>
                                    ) : (
                                      <span className="text-foreground">{row.actual}</span>
                                    )}
                                  </TableCell>

                                  <TableCell className="py-3.5 px-5 text-right text-muted-foreground">
                                    {row.unit}
                                  </TableCell>
                                </TableRow>

                                {isExpanded && (
                                  <TableRow className="border-b-0 bg-gradient-to-b from-muted/55 via-muted/25 to-transparent hover:bg-gradient-to-b hover:from-muted/55 hover:via-muted/25 hover:to-transparent dark:from-muted/40 dark:via-muted/15 dark:to-transparent font-sans">
                                    <TableCell colSpan={6} className="p-0">
                                      <div className="flex flex-col gap-3 border-t border-border/40 py-4 pl-[56px] pr-5">
                                        <div className="flex max-w-3xl flex-col gap-1">
                                          <span className="text-[11px] font-semibold uppercase tracking-wider text-foreground/75">
                                            Summary
                                          </span>
                                          <p className="text-[13px] leading-relaxed text-muted-foreground whitespace-normal font-sans">
                                            {getCalendarEventSummary(row.event, row.unit)}
                                          </p>
                                        </div>

                                        <div className="flex w-fit flex-wrap items-center divide-x divide-border/60 rounded-lg border border-border/70 bg-background/85 text-xs shadow-2xs backdrop-blur-xs">
                                          <div className="flex flex-col gap-0.5 px-4 py-2">
                                            <span className="text-[11px] font-medium text-muted-foreground">
                                              Previous
                                            </span>
                                            <span className="font-semibold tabular-nums text-foreground">
                                              {row.previous}
                                              {row.unit ? ` ${row.unit}` : ''}
                                            </span>
                                          </div>
                                          <div className="flex flex-col gap-0.5 px-4 py-2">
                                            <span className="text-[11px] font-medium text-muted-foreground">
                                              Actual
                                            </span>
                                            <span
                                              className={cn(
                                                'font-semibold tabular-nums',
                                                row.actual !== '-' && row.actualTone === 'positive'
                                                  ? 'text-emerald-600 dark:text-emerald-400'
                                                  : row.actual !== '-' && row.actualTone === 'negative'
                                                    ? 'text-rose-600 dark:text-rose-400'
                                                    : 'text-foreground',
                                              )}
                                            >
                                              {row.actual}
                                              {row.actual !== '-' && row.unit ? ` ${row.unit}` : ''}
                                            </span>
                                          </div>
                                          <div className="flex flex-col gap-0.5 px-4 py-2">
                                            <span className="text-[11px] font-medium text-muted-foreground">
                                              Release Date
                                            </span>
                                            <span className="font-medium text-foreground whitespace-nowrap">
                                              {dateLabel}
                                            </span>
                                          </div>
                                        </div>
                                      </div>
                                    </TableCell>
                                  </TableRow>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </React.Fragment>
                      );
                      });
                    })()}
                  </TableBody>
                </Table>
              </div>
            </div>
        )}
      </div>

      {/* 2-Step Software Confirmation & Remove Alert Dialog */}
      <Dialog open={!!pendingAlertRow} onOpenChange={(open) => !open && setPendingAlertRow(null)}>
        <DialogContent className="sm:max-w-md font-sans">
          {alertDialogStep === 'remove' ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-base">
                  <BellIcon className="size-4 text-muted-foreground" />
                  Remove Scheduled Alert
                </DialogTitle>
                <DialogDescription>
                  Do you want to cancel and remove the scheduled notification for this event?
                </DialogDescription>
              </DialogHeader>

              {pendingAlertRow && (
                <div className="flex flex-col gap-2 rounded-lg border border-border/70 bg-muted/30 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Event</span>
                    <span className="font-semibold text-foreground">{pendingAlertRow.event}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Release Schedule</span>
                    <span className="font-medium text-foreground">
                      {pendingAlertRow.dateGroup} · 09:00 IST
                    </span>
                  </div>
                </div>
              )}

              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPendingAlertRow(null)}
                  className="cursor-pointer"
                >
                  Keep Alert
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => {
                    if (!pendingAlertRow) return;
                    const next = { ...alertIds };
                    delete next[pendingAlertRow.id];
                    setAlertIds(next);
                    try {
                      localStorage.setItem('zed_news_confirmed_alerts_v1', JSON.stringify(next));
                    } catch {}
                    setPendingAlertRow(null);
                  }}
                  className="cursor-pointer"
                >
                  Remove Alert
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-base">
                  <BellIcon weight="regular" className="size-4 text-foreground" />
                  Confirm Alert Scheduling
                </DialogTitle>
                <DialogDescription>
                  Are you sure you want to schedule an alert for{' '}
                  <span className="font-medium text-foreground">{pendingAlertRow?.event}</span>?
                </DialogDescription>
              </DialogHeader>

              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPendingAlertRow(null)}
                  disabled={alertSending}
                  className="cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={alertSending || !pendingAlertRow}
                  onClick={async () => {
                    if (!pendingAlertRow) return;
                    setAlertSending(true);
                    const row = pendingAlertRow;
                    const recipient =
                      user?.email && user.id !== 'usr_local_trader'
                        ? user.email
                        : 'balunithyapriya@gmail.com';
                    try {
                      await fetch('/api/alerts/email', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          type: 'news',
                          to: recipient,
                          event: row.event,
                          importance: row.importance,
                          previous: row.previous,
                          actual: row.actual,
                          unit: row.unit,
                          releaseDate: `${row.dateGroup} · 09:00 IST (Asia/Kolkata)`,
                        }),
                      });
                    } catch {}
                    const next = { ...alertIds, [row.id]: true };
                    setAlertIds(next);
                    try {
                      localStorage.setItem('zed_news_confirmed_alerts_v1', JSON.stringify(next));
                    } catch {}
                    setAlertSending(false);
                    setPendingAlertRow(null);
                  }}
                  className="cursor-pointer"
                >
                  {alertSending ? 'Scheduling…' : 'Confirm & Schedule'}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Block Trading Settings Dialog */}
      <Dialog open={blockDialogOpen} onOpenChange={setBlockDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Block Trading Settings</DialogTitle>
            <DialogDescription>
              Protect your capital during high-impact macroeconomic releases (RBI, Fed, CPI).
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4 py-2">
            <div className="flex items-center justify-between gap-4 rounded-lg border border-border/70 p-3">
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium">Pause new orders on High-Impact news</span>
                <span className="text-xs text-muted-foreground">
                  Show a caution lock {blockWindowMinutes} minutes before & after High-Impact INR/USD events.
                </span>
              </div>
              <Checkbox checked={blockHighImpact} onCheckedChange={(v) => setBlockHighImpact(!!v)} />
            </div>

            <div className="flex items-center justify-between gap-4 rounded-lg border border-border/70 p-3">
              <span className="text-sm font-medium">Buffer window (minutes)</span>
              <div className="flex items-center gap-1.5">
                {[5, 15, 30].map((mins) => (
                  <Button
                    key={mins}
                    type="button"
                    size="xs"
                    variant={blockWindowMinutes === mins ? 'default' : 'outline'}
                    onClick={() => setBlockWindowMinutes(mins)}
                    className="cursor-pointer"
                  >
                    {mins}m
                  </Button>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" onClick={() => setBlockDialogOpen(false)} className="cursor-pointer">
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
