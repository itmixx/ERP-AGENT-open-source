"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import { Bot, User } from "lucide-react";
import { ChatMessage } from "@/lib/types";
import ToolCallDisplay from "./ToolCallDisplay";
import StreamingText from "./StreamingText";

interface Props {
  message: ChatMessage;
  isStreaming?: boolean;
  showToolCalls?: boolean;
}

// 找到从 start 处 '{' 开始、与之配对的 '}' 位置（跳过字符串内的括号）
function findJsonEnd(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}

// 剥离模型意外复述出来的内部评审 JSON（result + criteria 结构），保留其余正文
function stripInternalJson(text: string): string {
  if (typeof text !== "string" || !text) return text ?? "";
  const marker =
    /\{\s*"result"\s*:\s*"(?:satisfied|needs_revision|failed|max_iterations_reached|grader_error)"/g;
  const ranges: Array<[number, number]> = [];
  let match: RegExpExecArray | null;
  while ((match = marker.exec(text)) !== null) {
    const end = findJsonEnd(text, match.index);
    if (end > match.index) {
      ranges.push([match.index, end]);
      marker.lastIndex = end;
    }
  }
  let out = text;
  for (let i = ranges.length - 1; i >= 0; i--) {
    const [start, end] = ranges[i];
    out = out.slice(0, start) + out.slice(end);
  }
  const cleaned = out.trimEnd();
  return cleaned || "（本轮无正文输出）";
}

export default function MessageBubble({
  message,
  isStreaming,
  showToolCalls = true,
}: Props) {
  const isUser = message.role === "user";
  const displayContent = isUser ? message.content : stripInternalJson(message.content);

  return (
    <div
      className={`flex gap-3 animate-fade-in ${isUser ? "justify-end" : "justify-start"}`}
    >
      {!isUser && (
        <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center shrink-0 mt-1">
          <Bot size={16} className="text-blue-600" />
        </div>
      )}

      <div
        className={`max-w-[75%] rounded-2xl px-4 py-3 ${
          isUser
            ? "bg-[#2563EB] text-white rounded-br-md"
            : "bg-white border border-gray-200 text-gray-800 rounded-bl-md shadow-sm"
        }`}
      >
        {/* 工具调用展示 */}
        {!isUser && showToolCalls && message.toolCalls && message.toolCalls.length > 0 && (
          <div className="mb-2">
            {message.toolCalls.map((tc) => (
              <ToolCallDisplay key={tc.id} toolCall={tc} />
            ))}
          </div>
        )}

        {/* 消息内容 */}
        {isUser ? (
          <p className="text-sm whitespace-pre-wrap">{displayContent}</p>
        ) : isStreaming && !displayContent ? (
          <StreamingText text="" />
        ) : isStreaming ? (
          <div className="text-sm">
            <StreamingText text={displayContent} />
          </div>
        ) : (
          <div className="text-sm markdown-body">
            <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]}>{displayContent}</ReactMarkdown>
          </div>
        )}

        {/* 来源标识 */}
        {!isUser && message.source && message.source !== "main" && (
          <div className="mt-2 pt-1.5 border-t border-gray-100">
            <span className="text-[10px] text-gray-400">
              来自: {message.source === "analyst" ? "采购分析专家" : "采购订单专家"}
            </span>
          </div>
        )}
      </div>

      {isUser && (
        <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center shrink-0 mt-1">
          <User size={16} className="text-gray-600" />
        </div>
      )}
    </div>
  );
}
