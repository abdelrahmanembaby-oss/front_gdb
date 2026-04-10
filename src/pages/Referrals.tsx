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
  Skeleton,
  Popover,
  PopoverTrigger,
  PopoverContent,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Input,
  Textarea,
  useDisclosure
} from "@heroui/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { 
  TbArrowLeft, 
  TbCopy, 
  TbUsers, 
  TbCircleCheck, 
  TbGift,
  TbInfoCircle,
  TbShare,
  TbMail,
  TbRefresh
} from "react-icons/tb";
import { useNavigate } from "react-router-dom";
import api from "../axios/Axios";

type ReferralStats = {
  total_invited: number;
  signed_up: number;
  qualified: number;
  pending_qualification: number;
  rewards_earned: number;
  next_reward_tier: string;
  next_tier_count: number;
  next_tier_remaining: number;
  progress_basis: string;
  progress_percent: number;
  qualification_window_hours: number;
  next_qualification_at?: string | null;
  next_qualification_in_seconds?: number | null;
};

type ReferralHistoryItem = {
  id: string;
  referred_user_name: string;
  email: string;
  status: string;
  reward_granted: boolean;
  created_at: string;
  qualified_at?: string | null;
  qualifies_at?: string | null;
  qualifies_in_seconds?: number | null;
};

type ReferralLinkData = {
  referral_code: string;
  referral_link: string;
};

const ReferralsPage: React.FC = () => {
  const navigate = useNavigate();
  const { isOpen, onOpen, onClose } = useDisclosure();
  const queryClient = useQueryClient();
  
  const [inviteEmail, setInviteEmail] = React.useState("");
  const [personalMessage, setPersonalMessage] = React.useState("");

  const formatCountdown = (seconds?: number | null) => {
    if (seconds == null) return null;
    if (seconds <= 0) return "Ready for qualification check";
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h ${minutes}m`;
    return `${minutes}m`;
  };

  // 1. Fetch Referral Stats
  const { data: stats, isLoading: isLoadingStats, isFetching: isFetchingStats } = useQuery({
    queryKey: ["referralStats"],
    queryFn: async (): Promise<ReferralStats> => {
      const { data } = await api.get("/referrals/stats");
      return data;
    },
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  // 2. Fetch Referral History
  const { data: history = [], isFetching: isFetchingHistory } = useQuery({
    queryKey: ["referralHistory"],
    queryFn: async (): Promise<ReferralHistoryItem[]> => {
      const { data } = await api.get("/referrals/history");
      return data;
    },
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  // 3. Fetch Referral Link
  const { data: linkData } = useQuery({
    queryKey: ["referralLink"],
    queryFn: async (): Promise<ReferralLinkData> => {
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

  const inviteMutation = useMutation({
    mutationFn: async (payload: { email: string; personal_message?: string }) => {
      const { data } = await api.post("/referrals/invite", payload);
      return data;
    },
    onSuccess: (data) => {
      if (data.success) {
        addToast({
          title: "Invitation Sent!",
          description: data.message,
          color: "success",
        });
        setInviteEmail("");
        setPersonalMessage("");
        queryClient.invalidateQueries({ queryKey: ["referralStats"] });
        queryClient.invalidateQueries({ queryKey: ["referralHistory"] });
        onClose();
      } else {
        addToast({
          title: "Failed to send",
          description: data.message,
          color: "danger",
        });
      }
    },
    onError: (err: any) => {
      addToast({
        title: "Error",
        description: err.response?.data?.detail || "Something went wrong",
        color: "danger",
      });
    }
  });

  const handleSendInvite = () => {
    if (!inviteEmail) return;
    inviteMutation.mutate({ email: inviteEmail, personal_message: personalMessage });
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
          <Card className="shadow-none border border-gray-100 rounded-[2.5rem] bg-gradient-to-br from-white to-gray-50/50 overflow-hidden">
            <CardBody className="p-8 md:p-12 lg:p-16">
              <div className="flex flex-col lg:flex-row items-center gap-16">
                <div className="flex-1 space-y-8 min-w-0">
                  <div className="inline-flex items-center gap-2 px-4 py-2 bg-[#2C798C]/10 rounded-full text-[#2C798C] font-bold text-xs uppercase tracking-widest">
                    <TbGift size={16} /> Referral Program
                  </div>
                  <div className="space-y-4">
                    <h2 className="text-4xl md:text-5xl font-black text-gray-900 leading-tight tracking-tight">
                      Grow the GriidAi <br /> Community
                    </h2>
                    <p className="text-lg text-gray-500 font-medium max-w-xl leading-relaxed">
                      Share your unique link with colleagues. Rewards are based on qualified referrals after the {stats?.qualification_window_hours ?? 48}h qualification window.
                    </p>
                  </div>
                  
                  <div className="pt-4 space-y-4">
                    <div className="w-full h-14 bg-white border-2 border-gray-100 rounded-2xl flex items-center px-5 font-mono font-bold text-gray-400 overflow-hidden shadow-sm">
                      <span className="truncate w-full">{linkData?.referral_link || "Generating link..."}</span>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-4">
                      <Button 
                        color="primary" 
                        className="flex-1 h-14 px-8 rounded-2xl font-bold text-lg shadow-xl shadow-blue-100 transition-transform active:scale-95"
                        onPress={copyToClipboard}
                        startContent={<TbCopy size={20} />}
                      >
                        Copy Link
                      </Button>
                      <Button 
                        variant="flat"
                        className="flex-1 h-14 px-8 rounded-2xl font-bold text-lg bg-[#2C798C]/10 text-[#2C798C] transition-transform active:scale-95"
                        onPress={onOpen}
                        startContent={<TbMail size={22} />}
                      >
                        Email Invite
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="w-full lg:w-96 flex-shrink-0">
                   <div className="bg-white p-8 rounded-[2rem] border border-gray-100 shadow-xl shadow-gray-200/40 space-y-8">
                      <div className="space-y-6">
                        <div className="flex justify-between items-center">
                          <span className="text-xs font-black text-gray-400 uppercase tracking-[0.2em]">Your Progress</span>
                          <div className="flex items-center gap-2 bg-[#2C798C]/10 px-3 py-1 rounded-full">
                            <span className="text-sm font-black text-[#2C798C]">
                              {stats?.qualified ?? 0} / {stats?.next_tier_count ?? 1}
                            </span>
                          </div>
                        </div>
                        
                        <div className="space-y-4">
                          <Progress 
                            value={stats?.progress_percent ?? 0}
                            className="h-4"
                            classNames={{
                              indicator: "bg-gradient-to-r from-[#2C798C] to-[#3db3cf] rounded-full",
                              track: "bg-gray-50 border border-gray-100 rounded-full"
                            }}
                          />
                          <div className="flex justify-between items-center text-[10px] font-bold text-gray-400 uppercase tracking-widest px-1">
                            <span>Started</span>
                            <span>Next Reward</span>
                          </div>
                          <div className="text-[11px] text-gray-500 font-semibold px-1">
                            Progress is based on qualified referrals only.
                          </div>
                          {stats && (stats.pending_qualification ?? 0) > 0 && (
                            <div className="text-[11px] text-gray-500 font-semibold px-1">
                              {stats.pending_qualification} pending qualification
                              {stats.next_qualification_in_seconds != null
                                ? ` • Next in ${formatCountdown(stats.next_qualification_in_seconds)}`
                                : ""}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="pt-4 border-t border-gray-50">
                        <p className="text-xs font-bold text-gray-500 text-center leading-relaxed">
                          {stats?.next_reward_tier || "Earn $50 credits with 3 referrals"}
                        </p>
                      </div>
                   </div>
                </div>
              </div>
            </CardBody>
          </Card>
        </motion.div>

        {/* Stats Grid */}
        <motion.div variants={itemVariants} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6">
          {[
            { label: "Total Invited", value: stats?.total_invited, icon: TbUsers, color: "blue" },
            { label: "Signed Up", value: stats?.signed_up, icon: TbShare, color: "orange" },
            { label: "Pending (48h)", value: stats?.pending_qualification, icon: TbInfoCircle, color: "yellow" },
            { label: "Qualified", value: stats?.qualified, icon: TbCircleCheck, color: "green" },
            { label: "Credits Earned", value: `$${stats?.rewards_earned?.toFixed(2) || "0.00"}`, icon: TbGift, color: "purple", expiryInfo: true },
          ].map((item, idx) => (
            <Card key={idx} className="shadow-none border border-gray-100 rounded-2xl">
              <CardBody className="p-6 flex flex-row items-center gap-4">
                <div className={`p-3 rounded-xl bg-${item.color}-50 text-${item.color}-500`}>
                  <item.icon size={24} />
                </div>
                <div className="flex flex-col flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-gray-400 uppercase tracking-tighter">{item.label}</span>
                    {item.expiryInfo && (
                      <Popover placement="top" showArrow>
                        <PopoverTrigger>
                          <button className="text-gray-300 hover:text-[#2C798C] transition-colors outline-none">
                            <TbInfoCircle size={14} />
                          </button>
                        </PopoverTrigger>
                        <PopoverContent className="p-4 max-w-[240px]">
                          <div className="space-y-2">
                            <p className="text-sm font-bold text-gray-900">Credit Expiry Policy</p>
                            <p className="text-xs text-gray-500 leading-relaxed">
                              Referral rewards are valid for <span className="text-[#2C798C] font-bold">30 days</span> from the date they are issued. Make sure to use them for your compute tasks before they expire!
                            </p>
                          </div>
                        </PopoverContent>
                      </Popover>
                    )}
                  </div>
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
                <div className="flex items-center gap-3">
                  <h3 className="font-bold text-gray-900 text-lg">Invitation History</h3>
                  <Button
                    isIconOnly
                    size="sm"
                    variant="light"
                    className="text-gray-400 hover:text-[#2C798C] transition-colors"
                    onPress={() => {
                      queryClient.invalidateQueries({ queryKey: ["referralStats"] });
                      queryClient.invalidateQueries({ queryKey: ["referralHistory"] });
                    }}
                    isLoading={isFetchingStats || isFetchingHistory}
                  >
                    <TbRefresh size={18} className={isFetchingStats || isFetchingHistory ? "animate-spin" : ""} />
                  </Button>
                </div>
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
                  <TableColumn className="bg-white text-xs font-bold uppercase text-gray-400 py-4">Qualification</TableColumn>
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
                      <TableCell className="text-sm font-semibold text-gray-500">
                        {item.status === "qualified" || item.status === "rewarded" ? (
                          <span className="text-green-600">Qualified</span>
                        ) : item.qualifies_in_seconds != null ? (
                          <span>In {formatCountdown(item.qualifies_in_seconds)}</span>
                        ) : (
                          "—"
                        )}
                      </TableCell>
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

      {/* Invitation Modal */}
      <Modal 
        isOpen={isOpen} 
        onClose={onClose}
        placement="center"
        backdrop="blur"
        classNames={{
          base: "rounded-[2rem] p-4",
          header: "text-2xl font-black",
          body: "py-6",
        }}
      >
        <ModalContent>
          <ModalHeader className="flex flex-col gap-1">Invite a Colleague</ModalHeader>
          <ModalBody>
            <div className="space-y-6">
              <Input
                label="Friend's Email"
                placeholder="colleague@company.com"
                labelPlacement="outside"
                type="email"
                value={inviteEmail}
                onValueChange={setInviteEmail}
                startContent={<TbMail className="text-gray-400" size={20} />}
                classNames={{
                  inputWrapper: "h-12 rounded-xl bg-gray-50 border-gray-100",
                  label: "font-bold text-gray-700"
                }}
              />
              <Textarea
                label="Personal Message (Optional)"
                placeholder="Check out GriidAi, it's awesome for geospatial data engineering!"
                labelPlacement="outside"
                value={personalMessage}
                onValueChange={setPersonalMessage}
                classNames={{
                  inputWrapper: "rounded-xl bg-gray-50 border-gray-100",
                  label: "font-bold text-gray-700"
                }}
              />
            </div>
          </ModalBody>
          <ModalFooter>
            <Button 
              variant="light" 
              onPress={onClose}
              className="font-bold rounded-xl"
            >
              Cancel
            </Button>
            <Button 
              color="primary" 
              onPress={handleSendInvite}
              isLoading={inviteMutation.isPending}
              isDisabled={!inviteEmail}
              className="font-bold rounded-xl px-8 shadow-lg shadow-blue-100"
              startContent={!inviteMutation.isPending && <TbShare size={18} />}
            >
              Send Invitation
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
};

export default ReferralsPage;
