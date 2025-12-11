import { Button, Select, SelectItem } from "@heroui/react";
import { FaArrowLeft, FaCode, FaHome, FaMagic, FaProjectDiagram } from "react-icons/fa";
import { useNavigate } from "react-router-dom";

interface DashboardHeaderProps {
  codeType: "tool" | "workflow";
  onCodeTypeChange: (type: "tool" | "workflow") => void;
}

export default function DashboardHeader({ codeType, onCodeTypeChange }: DashboardHeaderProps) {
  const navigate = useNavigate();

  return (
    <div className="mb-8">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <Button
            startContent={<FaHome />}
            onPress={() => navigate("/")}
            variant="flat"
          >
            Home
          </Button>
          <Button
            startContent={<FaArrowLeft />}
            onPress={() => navigate("/devdashboard")}
            variant="flat"
            className="bg-white shadow-sm border border-slate-200 hover:border-slate-300 transition-all"
          >
            Back to Dashboard
          </Button>
          <div>
            <h1 className="text-4xl font-bold text-slate-800 mb-2">
              Developer Dashboard - Codes
            </h1>
            <p className="text-slate-600">
              Manage and monitor your Python code repository
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <Button
            color="primary"
            size="lg"
            startContent={<FaMagic />}
            onPress={() => navigate("/generate-tool")}
            className="shadow-sm"
          >
            Generate Tool
          </Button>

          <Select
            size="lg"
            label="Code Type"
            selectedKeys={[codeType]}
            onSelectionChange={(keys) => {
              const selected = Array.from(keys)[0] as string;
              onCodeTypeChange(selected as "tool" | "workflow");
            }}
            renderValue={(selectedKeys) => {
              const selected = Array.from(selectedKeys)[0] as string;
              return (
                <div className="flex items-center gap-2">
                  {selected === "tool" ? (
                    <FaCode className="text-slate-600" />
                  ) : (
                    <FaProjectDiagram className="text-slate-600" />
                  )}
                  <span>{selected === "tool" ? "Tools" : "Workflows"}</span>
                </div>
              );
            }}
            className="w-[200px]"
            classNames={{
              trigger:
                "bg-white shadow-sm border border-slate-200 hover:border-slate-300 transition-all",
            }}
          >
            <SelectItem key="tool">
              <div className="flex items-center gap-2">
                <FaCode className="text-slate-600" />
                <span>Tools</span>
              </div>
            </SelectItem>
            <SelectItem key="workflow">
              <div className="flex items-center gap-2">
                <FaProjectDiagram className="text-slate-600" />
                <span>Workflows</span>
              </div>
            </SelectItem>
          </Select>
        </div>
      </div>
    </div>
  );
}
