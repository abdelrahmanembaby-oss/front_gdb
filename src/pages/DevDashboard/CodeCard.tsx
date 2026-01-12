import { Button, Card, CardBody, Chip } from "@heroui/react";
import { FaCalendarAlt, FaClock, FaCode, FaMagic, FaProjectDiagram } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import { CodeBlock } from "../../components/CodeBlock";
import type { PythonCode } from "../../types/api.types";

interface CodeCardProps {
  entry: PythonCode;
  index: number;
}

export default function CodeCard({ entry, index }: CodeCardProps) {
  const navigate = useNavigate();

  const handleGenerateTool = () => {
    navigate("/devdashboard/generate-tool", {
      state: {
        code: entry.code,
        description: entry.description
      }
    });
  };

  return (
    <Card
      className="shadow-sm hover:shadow-md transition-all duration-300 bg-white border border-slate-200"
      style={{
        animation: `fadeIn 0.3s ease-in-out ${index * 0.05}s both`
      }}
    >
      <CardBody className="p-6">
        <div className="flex items-start justify-between mb-4">
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-3">
              <Chip
                color={entry.type === "tool" ? "primary" : "secondary"}
                variant="flat"
                startContent={entry.type === "tool" ? <FaCode size={12} /> : <FaProjectDiagram size={12} />}
                className="font-semibold"
              >
                {entry.type.toUpperCase()}
              </Chip>
              {entry.created_at && (
                <div className="flex items-center gap-2 text-slate-500 text-sm">
                  <FaCalendarAlt size={13} />
                  <span>{new Date(entry.created_at).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric'
                  })}</span>
                </div>
              )}
              {entry.updated_at && (
                <div className="flex items-center gap-2 text-slate-400 text-sm">
                  <FaClock size={12} />
                  <span>Updated {new Date(entry.updated_at).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric'
                  })}</span>
                </div>
              )}
            </div>
            <h3 className="text-lg font-semibold text-slate-800 mb-1">
              {entry.description || `${entry.type.charAt(0).toUpperCase() + entry.type.slice(1)} #${entry.id.slice(0, 8)}`}
            </h3>
          </div>
          <Button
            color="primary"
            variant="flat"
            size="sm"
            startContent={<FaMagic />}
            onPress={handleGenerateTool}
            className="ml-4"
          >
            Generate Tool
          </Button>
        </div>

        <div className="bg-slate-50 rounded-lg p-4 border border-slate-200">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide flex items-center gap-2">
              <FaCode size={12} />
              Source Code
            </span>
            <span className="text-xs text-slate-500 font-mono">Python</span>
          </div>
          <CodeBlock className="max-h-[400px] rounded-lg" code={entry.code} />
        </div>
      </CardBody>
    </Card>
  );
}
