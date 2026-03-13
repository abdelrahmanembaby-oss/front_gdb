import React from "react";
import { 
  Button, 
  Card, 
  CardBody, 
  Table, 
  TableHeader, 
  TableColumn, 
  TableBody, 
  TableRow, 
  TableCell,
  Chip,
  Tooltip,
  addToast,
  Progress,
  Skeleton
} from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { 
  TbArrowLeft, 
  TbCopy, 
  TbUsers, 
  TbCircleCheck, 
  TbGift,
  TbInfoCircle,
  TbShare
} from "react-icons/tb";
import { useNavigate } from "react-router-dom";
import api from "../axios/Axios";
import { useAuth } from "../hooks/useAuth";

const ReferralsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  // 1. Fetch Referral Stats
  const { data: stats, isLoading: isLoadingStats } = useQuery({
    queryKey: ["referralStats"],
    queryFn: async () => {
      const { data } = await api.get("/referrals/stats");
      return data;
    },
  });

  // 2. Fetch Referral History
  const { data: history = [], isLoading: isLoadingHistory } = useQuery({
    queryKey: ["referralHistory"],
    queryFn: async () => {
      const { data } = await api.get("/referrals/history");
      return data;
    },
  });

  // 3. Fetch Referral Link
  const { data: linkData } = useQuery({
    queryKey: ["referralLink"],
    queryFn: async () => {
      const { data } = await api.get("/referrals/link");
      return data;
    },
  });

  const copyToClipboard = () => {
    if (linkData?.referral_link) {
      navigator.clipboard.writeText(linkData.referral_link);
      addToast({
        title: "Link Copied!",
        description: "Your referral link is ready to share.",
        color: "success",
      });
    }
  };

  const getStatusChip = (status: string) => {
    const config: Record<string, { color: any; label: string }> = {
      signed_up: { color: "primary", label: "Signed Up" },
      qualified: { color: "success", label: "Qualified" },
      rewarded: { color: "secondary", label: "Rewarded" },
      pending: { color: "warning", label: "Pending" },
      rejected: { color: "danger", label: "Rejected" },
    };
    const item = config[status] || { color: "default", label: status };
    return (
      <Chip size="sm" variant="flat" color={item.color} className="font-bold uppercase text-[10px]">
        {item.label}
      </Chip>
    );
  };

  const containerVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { 
      opacity: 1, 
      y: 0,
      transition: { duration: 0.5, staggerChildren: 0.1 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 10 },
    visible: { opacity: 1, y: 0 }
  };

  return (
    <div className="min-h-screen bg-white flex flex-col items-center py-12 px-4 md:px-8 font-sans">
      <motion.div 
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        className="w-full max-w-5xl space-y-10"
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <Button 
            variant="light" 
            startContent={<TbArrowLeft size={20} />} 
            onPress={() => navigate(-1)}
            className="text-gray-500 hover:text-[#2C798C] hover:bg-[#2C798C]/5 transition-all font-semibold rounded-xl"
          >
            Back to App
          </Button>
          
          <div className="flex flex-col items-end">
            <h1 className="text-2xl font-bold text-gray-900">Referral Program</h1>
            <p className="text-sm text-gray-500">Invite friends, earn compute credits.</p>
          </div>
        </div>

        {/* Hero Section: Share Link */}
        <motion.div variants={itemVariants}>
          <Card className="shadow-none border border-gray-100 rounded-[2rem] bg-gradient-to-br from-white to-gray-50 overflow-hidden">
            <CardBody className="p-10 md:p-12">
              <div className="flex flex-col md:flex-row items-center gap-12">
                <div className="flex-1 space-y-6">
                  <div className="inline-flex items-center gap-2 px-4 py-2 bg-[#2C798C]/5 rounded-full text-[#2C798C] font-bold text-xs uppercase tracking-widest">
                    <TbGift size={16} /> Earn rewards
                  </div>
                  <h2 className="text-4xl font-black text-gray-900 leading-tight">
                    Grow the GriidAi <br /> Community
                  </h2>
                  <p className="text-lg text-gray-500 font-medium max-w-md">
                    Share your unique link with colleagues. When they join and verify their account, you'll earn $50 in compute credits.
                  </p>
                  
                  <div className="pt-4 flex flex-col sm:flex-row gap-4">
                    <div className="flex-1 h-14 bg-white border-2 border-gray-100 rounded-2xl flex items-center px-4 font-mono font-bold text-gray-400 overflow-hidden truncate">
                      {linkData?.referral_link || "Generating link..."}
                    </div>
                    <Button 
                      color="primary" 
                      className="h-14 px-8 rounded-2xl font-bold text-lg shadow-xl shadow-blue-100"
                      onPress={copyToClipboard}
                      startContent={<TbCopy size={20} />}
                    >
                      Copy Link
                    </Button>
                  </div>
                </div>

                <div className="w-full md:w-72 space-y-6">
                   <div className="space-y-4">
                      <div className="flex justify-between items-end">
                        <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">Your Progress</span>
                        <span className="text-sm font-bold text-[#2C798C]">
                          {stats?.qualified || 0} / {stats?.next_tier_count || 1} Qualified
                        </span>
                      </div>
                      <Progress 
                        value={stats?.progress_percent || 0}
                        className="h-3"
                        classNames={{
                          indicator: "bg-[#2C798C] rounded-full",
                          track: "bg-white border border-gray-100 rounded-full"
                        }}
                      />
                      <p className="text-xs font-semibold text-gray-400 text-center">
                        {stats?.next_reward_tier || "Earn $50 credits with 3 referrals"}
                      </p>
                   </div>
                </div>
              </div>
            </CardBody>
          </Card>
        </motion.div>

        {/* Stats Grid */}
        <motion.div variants={itemVariants} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6">
          {[
            { label: "Total Invited", value: stats?.total_invited, icon: TbUsers, color: "blue" },
            { label: "Signed Up", value: stats?.signed_up, icon: TbShare, color: "orange" },
            { label: "Qualified", value: stats?.qualified, icon: TbCircleCheck, color: "green" },
            { label: "Credits Earned", value: `$${stats?.rewards_earned?.toFixed(2) || "0.00"}`, icon: TbGift, color: "purple" },
          ].map((item, idx) => (
            <Card key={idx} className="shadow-none border border-gray-100 rounded-2xl">
              <CardBody className="p-6 flex flex-row items-center gap-4">
                <div className={`p-3 rounded-xl bg-${item.color}-50 text-${item.color}-500`}>
                  <item.icon size={24} />
                </div>
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-gray-400 uppercase tracking-tighter">{item.label}</span>
                  <span className="text-2xl font-black text-gray-900">{isLoadingStats ? <Skeleton className="w-12 h-8 rounded-lg" /> : item.value}</span>
                </div>
              </CardBody>
            </Card>
          ))}
        </motion.div>

        {/* History Table */}
        <motion.div variants={itemVariants}>
          <Card className="shadow-none border border-gray-100 rounded-2xl overflow-hidden">
            <CardBody className="p-0">
              <div className="p-8 border-b border-gray-50 flex items-center justify-between">
                <h3 className="font-bold text-gray-900 text-lg">Invitation History</h3>
                <Tooltip content="Referrals are marked as 'Qualified' 48 hours after signup.">
                  <div className="cursor-help text-gray-400 hover:text-gray-600">
                    <TbInfoCircle size={20} />
                  </div>
                </Tooltip>
              </div>
              <Table 
                aria-label="Referral history" 
                className="shadow-none"
                removeWrapper
              >
                <TableHeader>
                  <TableColumn className="bg-white text-xs font-bold uppercase text-gray-400 py-4 px-8">Friend</TableColumn>
                  <TableColumn className="bg-white text-xs font-bold uppercase text-gray-400 py-4">Joined At</TableColumn>
                  <TableColumn className="bg-white text-xs font-bold uppercase text-gray-400 py-4">Status</TableColumn>
                  <TableColumn className="bg-white text-xs font-bold uppercase text-gray-400 py-4 px-8 text-right">Reward</TableColumn>
                </TableHeader>
                <TableBody emptyContent="No invitations yet. Share your link to get started!">
                  {history.map((item) => (
                    <TableRow key={item.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50/50 transition-colors">
                      <TableCell className="py-5 px-8">
                        <div className="flex flex-col">
                          <span className="font-bold text-gray-900 text-sm">{item.referred_user_name}</span>
                          <span className="text-xs text-gray-400 font-medium">{item.email}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm font-semibold text-gray-500">
                        {new Date(item.created_at).toLocaleDateString()}
                      </TableCell>
                      <TableCell>{getStatusChip(item.status)}</TableCell>
                      <TableCell className="text-right px-8 font-bold text-sm text-gray-400">
                        {item.reward_granted ? <span className="text-[#2C798C]">Rewarded</span> : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardBody>
          </Card>
        </motion.div>
      </motion.div>
    </div>
  );
};

export default ReferralsPage;
