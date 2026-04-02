import { Button, Select, SelectItem } from "@heroui/react";
import { FaArrowLeft, FaCode, FaHome, FaPlus, FaProjectDiagram } from "react-icons/fa";
import { useNavigate } from "react-router-dom";

interface DashboardHeaderProps {
  codeType: "tool" | "workflow";
  onCodeTypeChange: (type: "tool" | "workflow") => void;
  onAddCode?: () => void;
}

export default function DashboardHeader({ codeType, onCodeTypeChange, onAddCode }: DashboardHeaderProps) {
  const navigate = useNavigate();

  return (
    <div className="mb-8">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-6">
        <div className="flex items-start gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <Button
                startContent={<FaHome />}
                onPress={() => navigate("/")}
                variant="flat"
                size="sm"
              >
                Home
              </Button>
              <Button
                startContent={<FaArrowLeft />}
                onPress={() => navigate("/admindashboard")}
                variant="flat"
                size="sm"
                className="bg-white shadow-sm border border-slate-200 hover:border-slate-300 transition-all"
              >
                Back to Dashboard
              </Button>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-slate-800 mb-2">
                Codes Repository
              </h1>
              <p className="text-slate-600">
                Manage and monitor your Python {codeType} snippets
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Select
            size="md"
            label="Filter by Type"
            labelPlacement="outside"
            selectedKeys={[codeType]}
            onSelectionChange={(keys) => {
              const selected = Array.from(keys)[0] as string;
              onCodeTypeChange(selected as "tool" | "workflow");
            }}
            renderValue={() => {
              const selected = codeType;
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
            className="w-[180px]"
            classNames={{
              trigger:
                "bg-white shadow-sm border border-slate-200 hover:border-slate-300 transition-all",
            }}
          >
            <SelectItem key="tool" textValue="Tools">
              <div className="flex items-center gap-2">
                <FaCode className="text-slate-600" />
                <span>Tools</span>
              </div>
            </SelectItem>
            <SelectItem key="workflow" textValue="Workflows">
              <div className="flex items-center gap-2">
                <FaProjectDiagram className="text-slate-600" />
                <span>Workflows</span>
              </div>
            </SelectItem>
          </Select>

          {onAddCode && (
            <div className="pt-6">
                <Button
                    color="primary"
                    startContent={<FaPlus />}
                    onPress={onAddCode}
                    className="font-semibold shadow-md"
                    size="md"
                >
                    Add Code
                </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}