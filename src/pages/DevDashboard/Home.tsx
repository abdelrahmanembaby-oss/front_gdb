import { Button, Card, CardBody, Link } from "@heroui/react";
import { useNavigate } from "react-router-dom";
import { FaCode, FaCog, FaHome, FaChartLine, FaUserShield, FaServer, FaArchive } from "react-icons/fa";
import { useAuth } from "../../hooks/useAuth";

export default function DevDashboardHome() {
  const navigate = useNavigate();
  const { hasRole } = useAuth();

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
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl mx-auto mt-16">
          {/* Codes Card */}
          <Card
            className="shadow-lg hover:shadow-xl transition-all duration-300 cursor-pointer border border-slate-200 bg-white"
            onClick={() => navigate("/devdashboard/codes")}
          >
            <CardBody className="p-12 text-center">
              <div className="mb-6 flex justify-center">
                <div className="bg-blue-100 p-6 rounded-full">
                  <FaCode size={64} className="text-blue-600" />
                </div>
              </div>
              <h2 className="text-3xl font-bold text-slate-800 mb-4">Codes</h2>
              <p className="text-slate-600 text-lg mb-6">
                View and manage Python code entries in review
              </p>
              <Button
                color="primary"
                size="lg"
                className="w-full"
                onPress={() => navigate("/devdashboard/codes")}
              >
                Go to Codes
              </Button>
            </CardBody>
          </Card>

          {/* Tools Card */}
          <Card
            className="shadow-lg hover:shadow-xl transition-all duration-300 cursor-pointer border border-slate-200 bg-white"
            onClick={() => navigate("/devdashboard/tools")}
          >
            <CardBody className="p-12 text-center">
              <div className="mb-6 flex justify-center">
                <div className="bg-green-100 p-6 rounded-full">
                  <FaCog size={64} className="text-green-600" />
                </div>
              </div>
              <h2 className="text-3xl font-bold text-slate-800 mb-4">Tools</h2>
              <p className="text-slate-600 text-lg mb-6">
                Manage actual tools and workflow tools
              </p>
              <Button
                color="success"
                size="lg"
                className="w-full"
                onPress={() => navigate("/devdashboard/tools")}
              >
                Go to Tools
              </Button>
            </CardBody>
          </Card>

          {/* Jobs Card */}
          <Card
            className="shadow-lg hover:shadow-xl transition-all duration-300 cursor-pointer border border-slate-200 bg-white"
            onClick={() => navigate("/devdashboard/jobs")}
          >
            <CardBody className="p-12 text-center">
              <div className="mb-6 flex justify-center">
                <div className="bg-cyan-100 p-6 rounded-full">
                  <FaServer size={64} className="text-cyan-600" />
                </div>
              </div>
              <h2 className="text-3xl font-bold text-slate-800 mb-4">Hardware</h2>
              <p className="text-slate-600 text-lg mb-6">
                Configure compute tiers, vCPU/RAM limits and pricing
              </p>
              <Button
                color="primary"
                variant="flat"
                size="lg"
                className="w-full"
                onPress={() => navigate("/devdashboard/jobs")}
              >
                Manage Tiers
              </Button>
            </CardBody>
          </Card>

          {/* Usage Reports Card - Only for Admins and Super Admins */}
          {hasRole(["admin", "super_admin"]) && (
            <Card
              className="shadow-lg hover:shadow-xl transition-all duration-300 cursor-pointer border border-slate-200 bg-white"
              onClick={() => navigate("/devdashboard/usage")}
            >
              <CardBody className="p-12 text-center">
                <div className="mb-6 flex justify-center">
                  <div className="bg-amber-100 p-6 rounded-full">
                    <FaChartLine size={64} className="text-amber-600" />
                  </div>
                </div>
                <h2 className="text-3xl font-bold text-slate-800 mb-4">
                  Usage Reports
                </h2>
                <p className="text-slate-600 text-lg mb-6">
                  Search users and review LLM usage ranges
                </p>
                <Button
                  color="warning"
                  size="lg"
                  className="w-full"
                  onPress={() => navigate("/devdashboard/usage")}
                >
                  View Reports
                </Button>
              </CardBody>
            </Card>
          )}

          {/* Performance Report Card */}
          <Card
            className="shadow-lg hover:shadow-xl transition-all duration-300 cursor-pointer border border-slate-200 bg-white"
            onClick={() => navigate("/devdashboard/performance")}
          >
            <CardBody className="p-12 text-center">
              <div className="mb-6 flex justify-center">
                <div className="bg-indigo-100 p-6 rounded-full">
                  <FaChartLine size={64} className="text-indigo-600" />
                </div>
              </div>
              <h2 className="text-3xl font-bold text-slate-800 mb-4">
                Performance
              </h2>
              <p className="text-slate-600 text-lg mb-6">
                Audit hardware utilization and efficiency metrics
              </p>
              <Button
                color="secondary"
                variant="flat"
                size="lg"
                className="w-full"
                onPress={() => navigate("/devdashboard/performance")}
              >
                View Utilization
              </Button>
            </CardBody>
          </Card>

          {/* Packages Registry Card */}
          <Card
            className="shadow-lg hover:shadow-xl transition-all duration-300 cursor-pointer border border-slate-200 bg-white"
            onClick={() => navigate("/devdashboard/packages")}
          >
            <CardBody className="p-12 text-center">
              <div className="mb-6 flex justify-center">
                <div className="bg-orange-100 p-6 rounded-full">
                  <FaArchive size={64} className="text-orange-600" />
                </div>
              </div>
              <h2 className="text-3xl font-bold text-slate-800 mb-4">
                Packages
              </h2>
              <p className="text-slate-600 text-lg mb-6">
                Audit dependencies, verify licenses and citations
              </p>
              <Button
                color="warning"
                variant="flat"
                size="lg"
                className="w-full"
                onPress={() => navigate("/devdashboard/packages")}
              >
                Manage Registry
              </Button>
            </CardBody>
          </Card>

          {/* User Management Card - Only for Super Admins */}
          {hasRole("super_admin") && (
            <Card
              className="shadow-lg hover:shadow-xl transition-all duration-300 cursor-pointer border border-slate-200 bg-white"
              onClick={() => navigate("/devdashboard/user-management")}
            >
              <CardBody className="p-12 text-center">
                <div className="mb-6 flex justify-center">
                  <div className="bg-purple-100 p-6 rounded-full">
                    <FaUserShield size={64} className="text-purple-600" />
                  </div>
                </div>
                <h2 className="text-3xl font-bold text-slate-800 mb-4">
                  User Management
                </h2>
                <p className="text-slate-600 text-lg mb-6">
                  Manage user roles and permissions
                </p>
                <Button
                  color="secondary"
                  size="lg"
                  className="w-full"
                  onPress={() => navigate("/devdashboard/user-management")}
                >
                  Manage Users
                </Button>
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
