import { Button, Card, CardBody, Link } from "@heroui/react";
import { useNavigate } from "react-router-dom";
import { FaCode, FaCog, FaHome, FaChartLine, FaUserShield, FaServer, FaArchive, FaShieldAlt, FaMap, FaCommentDots, FaFileInvoiceDollar, FaUserCheck } from "react-icons/fa";
import { useAuth } from "../../hooks/useAuth";
import { config } from "@/config/config";
export default function AdminDashboardHome() {
  const navigate = useNavigate();
  const { hasRole } = useAuth();
  const appVersionLabel = `App: ${config.frontendCommitSha} || ${config.backendCommitSha}`;
  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-7xl mx-auto">
        <div className="mb-8">
          <div className="flex items-center gap-4 mb-6">
            <Button
              startContent={<FaHome />}
              onPress={() => navigate("/")}
              variant="flat"
              className="bg-white shadow-sm border border-slate-200 hover:border-slate-300 transition-all"
            >
              Home
            </Button>
            <div>
              <h1 className="text-4xl font-bold text-slate-800 mb-2">
                Developer Dashboard
              </h1>
              <p className="text-slate-600">
                Manage codes and tools
              </p>
              <p className="mt-2 font-mono text-xs text-slate-400">
                {appVersionLabel}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 max-w-7xl mx-auto mt-12">
          {/* Codes Card */}
          <Card
            className="shadow-md hover:shadow-lg transition-all duration-300 cursor-pointer border border-slate-200 bg-white"
            onClick={() => navigate("/admindashboard/codes")}
          >
            <CardBody className="p-8 text-center flex flex-col items-center">
              <div className="mb-4">
                <div className="bg-blue-100 p-4 rounded-2xl">
                  <FaCode size={40} className="text-blue-600" />
                </div>
              </div>
              <h2 className="text-xl font-bold text-slate-800 mb-2">Codes</h2>
              <p className="text-slate-500 text-sm mb-6 flex-1">
                View and manage Python code entries in review
              </p>
              <Button
                color="primary"
                size="sm"
                className="w-full font-bold"
                onPress={() => navigate("/admindashboard/codes")}
              >
                Go to Codes
              </Button>
            </CardBody>
          </Card>

          {/* Tools Card */}
          <Card
            className="shadow-md hover:shadow-lg transition-all duration-300 cursor-pointer border border-slate-200 bg-white"
            onClick={() => navigate("/admindashboard/tools")}
          >
            <CardBody className="p-8 text-center flex flex-col items-center">
              <div className="mb-4">
                <div className="bg-green-100 p-4 rounded-2xl">
                  <FaCog size={40} className="text-green-600" />
                </div>
              </div>
              <h2 className="text-xl font-bold text-slate-800 mb-2">Tools</h2>
              <p className="text-slate-500 text-sm mb-6 flex-1">
                Manage actual tools and workflow tools
              </p>
              <Button
                color="success"
                size="sm"
                className="w-full font-bold text-white"
                onPress={() => navigate("/admindashboard/tools")}
              >
                Go to Tools
              </Button>
            </CardBody>
          </Card>

          {/* Jobs Card */}
          <Card
            className="shadow-md hover:shadow-lg transition-all duration-300 cursor-pointer border border-slate-200 bg-white"
            onClick={() => navigate("/admindashboard/jobs")}
          >
            <CardBody className="p-8 text-center flex flex-col items-center">
              <div className="mb-4">
                <div className="bg-cyan-100 p-4 rounded-2xl">
                  <FaServer size={40} className="text-cyan-600" />
                </div>
              </div>
              <h2 className="text-xl font-bold text-slate-800 mb-2">Hardware</h2>
              <p className="text-slate-500 text-sm mb-6 flex-1">
                Configure compute tiers and pricing
              </p>
              <Button
                color="primary"
                variant="flat"
                size="sm"
                className="w-full font-bold"
                onPress={() => navigate("/admindashboard/jobs")}
              >
                Manage Tiers
              </Button>
            </CardBody>
          </Card>

          {/* Usage Reports Card - Only for Admins and Super Admins */}
          {hasRole(["admin", "super_admin"]) && (
            <Card
              className="shadow-md hover:shadow-lg transition-all duration-300 cursor-pointer border border-slate-200 bg-white"
              onClick={() => navigate("/admindashboard/usage")}
            >
              <CardBody className="p-8 text-center flex flex-col items-center">
                <div className="mb-4">
                  <div className="bg-amber-100 p-4 rounded-2xl">
                    <FaChartLine size={40} className="text-amber-600" />
                  </div>
                </div>
                <h2 className="text-xl font-bold text-slate-800 mb-2">
                  Usage Reports
                </h2>
                <p className="text-slate-500 text-sm mb-6 flex-1">
                  Search users and review LLM usage ranges
                </p>
                <Button
                  color="warning"
                  size="sm"
                  className="w-full font-bold text-white"
                  onPress={() => navigate("/admindashboard/usage")}
                >
                  View Reports
                </Button>
              </CardBody>
            </Card>
          )}

          {/* Prompt Lab Card - Only for Admins and Super Admins */}
          {/* {hasRole(["admin", "super_admin"]) && (
            <Card
              className="shadow-md hover:shadow-lg transition-all duration-300 cursor-pointer border border-slate-200 bg-white"
              onClick={() => navigate("/admindashboard/prompts")}
            >
              <CardBody className="p-8 text-center flex flex-col items-center">
                <div className="mb-4">
                  <div className="bg-purple-100 p-4 rounded-2xl">
                    <FaCommentDots size={40} className="text-purple-600" />
                  </div>
                </div>
                <h2 className="text-xl font-bold text-slate-800 mb-2">
                  Prompt Lab
                </h2>
                <p className="text-slate-500 text-sm mb-6 flex-1">
                  Manage agent personas and system instructions
                </p>
                <Button
                  color="secondary"
                  size="sm"
                  className="w-full font-bold text-white"
                  onPress={() => navigate("/admindashboard/prompts")}
                >
                  Manage Prompts
                </Button>
              </CardBody>
            </Card>
          )} */}

          {/* Performance Report Card */}
          <Card
            className="shadow-md hover:shadow-lg transition-all duration-300 cursor-pointer border border-slate-200 bg-white"
            onClick={() => navigate("/admindashboard/performance")}
          >
            <CardBody className="p-8 text-center flex flex-col items-center">
              <div className="mb-4">
                <div className="bg-indigo-100 p-4 rounded-2xl">
                  <FaChartLine size={40} className="text-indigo-600" />
                </div>
              </div>
              <h2 className="text-xl font-bold text-slate-800 mb-2">
                Performance
              </h2>
              <p className="text-slate-500 text-sm mb-6 flex-1">
                Audit hardware utilization metrics
              </p>
              <Button
                color="secondary"
                variant="flat"
                size="sm"
                className="w-full font-bold"
                onPress={() => navigate("/admindashboard/performance")}
              >
                View Utilization
              </Button>
            </CardBody>
          </Card>
          <Card
            className="shadow-md hover:shadow-lg transition-all duration-300 cursor-pointer border border-slate-200 bg-white"
            onClick={() => navigate("/admindashboard/usage-hierarchy")}
          >
            <CardBody className="p-8 text-center flex flex-col items-center">
              <div className="mb-4">
                <div className="bg-teal-100 p-4 rounded-2xl">
                  <FaMap size={40} className="text-teal-600" />
                </div>
              </div>

              <h2 className="text-xl font-bold text-slate-800 mb-2">
                Report 1
              </h2>

              <p className="text-slate-500 text-sm mb-6 flex-1">
               User → Session → Model → Prompts
              </p>

              <Button
                color="secondary"
                size="sm"
                className="w-full font-bold text-white"
                onPress={() => navigate("/admindashboard/usage-hierarchy")}
              >
                Genrate report
              </Button>
            </CardBody>
          </Card>

          {/* Report 2 Card */}
          <Card
            className="shadow-md hover:shadow-lg transition-all duration-300 cursor-pointer border border-slate-200 bg-white"
            onClick={() => navigate("/admindashboard/cost-report")}
          >
            <CardBody className="p-8 text-center flex flex-col items-center">
              <div className="mb-4">
                <div className="bg-pink-100 p-4 rounded-2xl">
                  <FaUserShield size={40} className="text-pink-600" />
                </div>
              </div>
              <h2 className="text-xl font-bold text-slate-800 mb-2">
                Report 2
              </h2>
              <p className="text-slate-500 text-sm mb-6 flex-1">
                View tasks usages by user
              </p>
              <Button
                color="secondary"
                variant="flat"
                size="sm"
                className="w-full font-bold"
                onPress={() => navigate("/admindashboard/cost-report")}
              >
                View Report
              </Button>
            </CardBody>
          </Card>

          {/* Third-Party Governance Hub Card */}
          <Card
            className="shadow-md hover:shadow-lg transition-all duration-300 cursor-pointer border border-slate-200 bg-white"
            onClick={() => navigate("/admindashboard/third-party-governance")}
          >
            <CardBody className="p-8 text-center flex flex-col items-center">
              <div className="mb-4">
                <div className="bg-orange-100 p-4 rounded-2xl">
                  <FaShieldAlt size={40} className="text-orange-600" />
                </div>
              </div>
              <h2 className="text-xl font-bold text-slate-800 mb-2">
                Third-Party Governance Hub
              </h2>
              <p className="text-slate-500 text-sm mb-6 flex-1">
                Audit packages, APIs, and tools
              </p>
              <Button
                color="warning"
                variant="flat"
                size="sm"
                className="w-full font-bold"
                onPress={() => navigate("/admindashboard/third-party-governance")}
              >
                Manage Registry
              </Button>
            </CardBody>
          </Card>

          {/* System Settings Card - Only for Super Admins */}
          {hasRole("super_admin") && (
            <Card
              className="shadow-md hover:shadow-lg transition-all duration-300 cursor-pointer border border-slate-200 bg-white"
              onClick={() => navigate("/admindashboard/settings")}
            >
              <CardBody className="p-8 text-center flex flex-col items-center">
                <div className="mb-4">
                  <div className="bg-slate-100 p-4 rounded-2xl">
                    <FaCog size={40} className="text-slate-600" />
                  </div>
                </div>
                <h2 className="text-xl font-bold text-slate-800 mb-2">
                  System Settings
                </h2>
                <p className="text-slate-500 text-sm mb-6 flex-1">
                  Manage dynamic config and rate limits
                </p>
                <Button
                  color="default"
                  variant="flat"
                  size="sm"
                  className="w-full font-bold"
                  onPress={() => navigate("/admindashboard/settings")}
                >
                  Configure System
                </Button>
              </CardBody>
            </Card>
          )}

          {/* User Management Card - Only for Super Admins */}
          {hasRole("super_admin") && (
            <Card
              className="shadow-md hover:shadow-lg transition-all duration-300 cursor-pointer border border-slate-200 bg-white"
              onClick={() => navigate("/admindashboard/user-management")}
            >
              <CardBody className="p-8 text-center flex flex-col items-center">
                <div className="mb-4">
                  <div className="bg-purple-100 p-4 rounded-2xl">
                    <FaUserShield size={40} className="text-purple-600" />
                  </div>
                </div>
                <h2 className="text-xl font-bold text-slate-800 mb-2">
                  User Management
                </h2>
                <p className="text-slate-500 text-sm mb-6 flex-1">
                  Manage user roles and permissions
                </p>
                <Button
                  color="secondary"
                  size="sm"
                  className="w-full font-bold"
                  onPress={() => navigate("/admindashboard/user-management")}
                >
                  Manage Users
                </Button>
              </CardBody>
            </Card>
          )}

          {/* Onboarding Progress Card - For Admins and Super Admins */}
          {hasRole(["admin", "super_admin"]) && (
            <Card
              className="shadow-md hover:shadow-lg transition-all duration-300 cursor-pointer border border-slate-200 bg-white"
              onClick={() => navigate("/admindashboard/onboarding")}
            >
              <CardBody className="p-8 text-center flex flex-col items-center">
                <div className="mb-4">
                  <div className="bg-[#2C798C]/10 p-4 rounded-2xl">
                    <FaUserCheck size={40} className="text-[#2C798C]" />
                  </div>
                </div>
                <h2 className="text-xl font-bold text-slate-800 mb-2">
                  Onboarding
                </h2>
                <p className="text-slate-500 text-sm mb-6 flex-1">
                  Track early adopter progress and codes
                </p>
                <Button
                  className="w-full font-bold bg-[#2C798C] text-white"
                  size="sm"
                  onPress={() => navigate("/admindashboard/onboarding")}
                >
                  Track Progress
                </Button>
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
