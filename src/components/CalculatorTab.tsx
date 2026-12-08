import React, { useState } from "react";
import { Calculator, PieChart, RotateCcw, Delete, Info } from "lucide-react";

type CalcMode = "general" | "equity";

export default function CalculatorTab() {
  const [mode, setMode] = useState<CalcMode>("general");

  // === 일반 계산기 상태 ===
  const [display, setDisplay] = useState("0");
  const [equation, setEquation] = useState("");
  const [prevValue, setPrevValue] = useState<number | null>(null);
  const [operator, setOperator] = useState<string | null>(null);
  const [waitingForNewValue, setWaitingForNewValue] = useState(false);

  // === 주식 지분율 계산기 상태 ===
  const [totalCommon, setTotalCommon] = useState<string>("");
  const [totalPreferred, setTotalPreferred] = useState<string>("");
  const [myCommon, setMyCommon] = useState<string>("");
  const [myPreferred, setMyPreferred] = useState<string>("");

  const [newIssuedCommon, setNewIssuedCommon] = useState<string>("");
  const [newIssuedPreferred, setNewIssuedPreferred] = useState<string>("");
  const [newBuyCommon, setNewBuyCommon] = useState<string>("");
  const [newBuyPreferred, setNewBuyPreferred] = useState<string>("");

  // ==============================
  // 일반 계산기 로직
  // ==============================
  const handleNumClick = (num: string) => {
    if (waitingForNewValue) {
      setDisplay(num);
      setWaitingForNewValue(false);
    } else {
      setDisplay(display === "0" ? num : display + num);
    }
  };

  const calculate = (a: number, b: number, op: string) => {
    switch (op) {
      case "+":
        return a + b;
      case "-":
        return a - b;
      case "×":
        return a * b;
      case "÷":
        return b === 0 ? 0 : a / b;
      default:
        return b;
    }
  };

  const handleOpClick = (op: string) => {
    const currentNum = parseFloat(display);

    if (prevValue === null) {
      setPrevValue(currentNum);
      setEquation(`${currentNum} ${op}`);
    } else if (operator) {
      const result = calculate(prevValue, currentNum, operator);
      setPrevValue(result);
      setDisplay(String(result));
      setEquation(`${result} ${op}`);
    }

    setOperator(op);
    setWaitingForNewValue(true);
  };

  const handleEqual = () => {
    if (operator && prevValue !== null) {
      const currentNum = parseFloat(display);
      const result = calculate(prevValue, currentNum, operator);
      setDisplay(String(result));
      setPrevValue(null);
      setOperator(null);
      setEquation("");
      setWaitingForNewValue(true);
    }
  };

  const handleClear = () => {
    setDisplay("0");
    setPrevValue(null);
    setOperator(null);
    setEquation("");
    setWaitingForNewValue(false);
  };

  const handleBackspace = () => {
    if (waitingForNewValue) return;
    if (display.length > 1) {
      setDisplay(display.slice(0, -1));
    } else {
      setDisplay("0");
    }
  };

  const handleDot = () => {
    if (waitingForNewValue) {
      setDisplay("0.");
      setWaitingForNewValue(false);
    } else if (!display.includes(".")) {
      setDisplay(display + ".");
    }
  };

  // ==============================
  // 지분율 계산 로직
  // ==============================
  const parseNum = (v: string) => parseFloat(v.replace(/,/g, "")) || 0;

  const currentVotingEquity = () => {
    const total = parseNum(totalCommon);
    const mine = parseNum(myCommon);
    return total === 0 ? 0 : (mine / total) * 100;
  };

  const currentTotalEquity = () => {
    const total = parseNum(totalCommon) + parseNum(totalPreferred);
    const mine = parseNum(myCommon) + parseNum(myPreferred);
    return total === 0 ? 0 : (mine / total) * 100;
  };

  const expectedVotingEquity = () => {
    const expectedTotal = parseNum(totalCommon) + parseNum(newIssuedCommon);
    const expectedMine = parseNum(myCommon) + parseNum(newBuyCommon);
    return expectedTotal === 0 ? 0 : (expectedMine / expectedTotal) * 100;
  };

  const expectedTotalEquity = () => {
    const expectedTotal =
      parseNum(totalCommon) +
      parseNum(totalPreferred) +
      parseNum(newIssuedCommon) +
      parseNum(newIssuedPreferred);
    const expectedMine =
      parseNum(myCommon) +
      parseNum(myPreferred) +
      parseNum(newBuyCommon) +
      parseNum(newBuyPreferred);
    return expectedTotal === 0 ? 0 : (expectedMine / expectedTotal) * 100;
  };

  const formatNumberInput = (val: string) => {
    const num = val.replace(/[^0-9]/g, "");
    if (!num) return "";
    return parseInt(num, 10).toLocaleString();
  };

  const clearEquity = () => {
    setTotalCommon("");
    setTotalPreferred("");
    setMyCommon("");
    setMyPreferred("");
    setNewIssuedCommon("");
    setNewIssuedPreferred("");
    setNewBuyCommon("");
    setNewBuyPreferred("");
  };

  const showExpected = !!(
    newIssuedCommon ||
    newIssuedPreferred ||
    newBuyCommon ||
    newBuyPreferred
  );

  const votingDiff = expectedVotingEquity() - currentVotingEquity();
  const totalDiff = expectedTotalEquity() - currentTotalEquity();

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-6">
      <div className="w-full border-b border-[#E2E6EE] dark:border-[#232936] pb-5 mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F141C] dark:text-[#F3F5F8] tracking-tight">
            실무 계산기
          </h1>
          <p className="text-sm text-[#4B5565] dark:text-[#94A0B8] mt-1">
            문서 수치 검산용 일반 계산기와 보통주·우선주 지분율 시뮬레이션을 제공합니다.
          </p>
        </div>

        <div className="inline-flex bg-[#F1F3F7] dark:bg-[#181C26] p-1 rounded-lg border border-[#E2E6EE] dark:border-[#232936] gap-1 shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setMode("general")}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              mode === "general"
                ? "bg-white dark:bg-[#12151C] text-[#0F141C] dark:text-[#F3F5F8] shadow-2xs"
                : "text-[#4B5565] dark:text-[#94A0B8] hover:text-[#0F141C] dark:hover:text-[#F3F5F8]"
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            일반 계산기
          </button>
          <button
            type="button"
            onClick={() => setMode("equity")}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              mode === "equity"
                ? "bg-white dark:bg-[#12151C] text-[#0F141C] dark:text-[#F3F5F8] shadow-2xs"
                : "text-[#4B5565] dark:text-[#94A0B8] hover:text-[#0F141C] dark:hover:text-[#F3F5F8]"
            }`}
          >
            <PieChart className="w-3.5 h-3.5" />
            지분율 계산기
          </button>
        </div>
      </div>

      {mode === "general" ? (
        <div className="max-w-xs mx-auto bg-white dark:bg-[#12151C] rounded-xl p-5 border border-[#E2E6EE] dark:border-[#232936]">
          {/* 디스플레이 */}
          <div className="bg-[#F1F3F7] dark:bg-[#0B0D11] border border-[#E2E6EE] dark:border-[#232936] rounded-lg p-4 mb-4 flex flex-col items-end justify-end h-24 overflow-hidden">
            <span className="text-[#697586] dark:text-[#94A0B8] text-xs h-5 font-mono mb-1 truncate w-full text-right">
              {equation}
            </span>
            <span className="text-[#0F141C] dark:text-[#F3F5F8] text-3xl font-semibold font-mono tracking-tight truncate w-full text-right">
              {display}
            </span>
          </div>

          {/* 키패드 */}
          <div className="grid grid-cols-4 gap-2">
            <button
              type="button"
              onClick={handleClear}
              className="col-span-2 bg-[#FEF2F2] dark:bg-[#7F1D1D]/30 hover:bg-[#FEE2E2] dark:hover:bg-[#7F1D1D]/50 text-[#DC2626] dark:text-[#F87171] border border-[#FECACA] dark:border-[#7F1D1D] rounded-lg py-3 text-sm font-bold transition-colors cursor-pointer"
            >
              AC
            </button>
            <button
              type="button"
              onClick={handleBackspace}
              className="bg-[#F1F3F7] dark:bg-[#181C26] hover:bg-[#E2E6EE] dark:hover:bg-[#232936] text-[#0F141C] dark:text-[#F3F5F8] border border-[#E2E6EE] dark:border-[#232936] rounded-lg py-3 flex items-center justify-center transition-colors cursor-pointer"
              aria-label="지우기"
            >
              <Delete className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleOpClick("÷")}
              className="bg-[#EFF6FF] dark:bg-[#172554]/40 hover:bg-[#DBEAFE] text-[#2563EB] dark:text-[#60A5FA] border border-[#BFDBFE] dark:border-[#1E3A8A] rounded-lg py-3 text-lg font-semibold transition-colors cursor-pointer"
            >
              ÷
            </button>

            {["7", "8", "9"].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => handleNumClick(n)}
                className="bg-[#F8F9FB] dark:bg-[#181C26] hover:bg-[#F1F3F7] dark:hover:bg-[#232936] text-[#0F141C] dark:text-[#F3F5F8] border border-[#E2E6EE] dark:border-[#232936] rounded-lg py-3 text-base font-mono font-semibold transition-colors cursor-pointer"
              >
                {n}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleOpClick("×")}
              className="bg-[#EFF6FF] dark:bg-[#172554]/40 hover:bg-[#DBEAFE] text-[#2563EB] dark:text-[#60A5FA] border border-[#BFDBFE] dark:border-[#1E3A8A] rounded-lg py-3 text-lg font-semibold transition-colors cursor-pointer"
            >
              ×
            </button>

            {["4", "5", "6"].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => handleNumClick(n)}
                className="bg-[#F8F9FB] dark:bg-[#181C26] hover:bg-[#F1F3F7] dark:hover:bg-[#232936] text-[#0F141C] dark:text-[#F3F5F8] border border-[#E2E6EE] dark:border-[#232936] rounded-lg py-3 text-base font-mono font-semibold transition-colors cursor-pointer"
              >
                {n}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleOpClick("-")}
              className="bg-[#EFF6FF] dark:bg-[#172554]/40 hover:bg-[#DBEAFE] text-[#2563EB] dark:text-[#60A5FA] border border-[#BFDBFE] dark:border-[#1E3A8A] rounded-lg py-3 text-lg font-semibold transition-colors cursor-pointer"
            >
              -
            </button>

            {["1", "2", "3"].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => handleNumClick(n)}
                className="bg-[#F8F9FB] dark:bg-[#181C26] hover:bg-[#F1F3F7] dark:hover:bg-[#232936] text-[#0F141C] dark:text-[#F3F5F8] border border-[#E2E6EE] dark:border-[#232936] rounded-lg py-3 text-base font-mono font-semibold transition-colors cursor-pointer"
              >
                {n}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleOpClick("+")}
              className="bg-[#EFF6FF] dark:bg-[#172554]/40 hover:bg-[#DBEAFE] text-[#2563EB] dark:text-[#60A5FA] border border-[#BFDBFE] dark:border-[#1E3A8A] rounded-lg py-3 text-lg font-semibold transition-colors cursor-pointer"
            >
              +
            </button>

            <button
              type="button"
              onClick={() => handleNumClick("0")}
              className="col-span-2 bg-[#F8F9FB] dark:bg-[#181C26] hover:bg-[#F1F3F7] dark:hover:bg-[#232936] text-[#0F141C] dark:text-[#F3F5F8] border border-[#E2E6EE] dark:border-[#232936] rounded-lg py-3 text-base font-mono font-semibold transition-colors cursor-pointer"
            >
              0
            </button>
            <button
              type="button"
              onClick={handleDot}
              className="bg-[#F8F9FB] dark:bg-[#181C26] hover:bg-[#F1F3F7] dark:hover:bg-[#232936] text-[#0F141C] dark:text-[#F3F5F8] border border-[#E2E6EE] dark:border-[#232936] rounded-lg py-3 text-base font-mono font-semibold transition-colors cursor-pointer"
            >
              .
            </button>
            <button
              type="button"
              onClick={handleEqual}
              className="bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg py-3 text-lg font-semibold transition-colors cursor-pointer"
            >
              =
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#12151C] p-4 rounded-xl border border-[#E2E6EE] dark:border-[#232936]">
            <p className="text-xs text-[#4B5565] dark:text-[#94A0B8] flex items-center gap-1.5">
              <Info className="w-4 h-4 text-[#2563EB] shrink-0" />
              의결권은 보통주 기준이며, 경제적 지분율은 보통주와 우선주를 합산하여 계산합니다.
            </p>
            <button
              type="button"
              onClick={clearEquity}
              className="flex items-center gap-1.5 text-xs font-semibold text-[#4B5565] dark:text-[#94A0B8] hover:text-[#0F141C] dark:hover:text-[#F3F5F8] bg-[#F8F9FB] dark:bg-[#181C26] border border-[#E2E6EE] dark:border-[#232936] px-3 py-1.5 rounded-lg transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" /> 초기화
            </button>
          </div>

          {/* 현재 주식 상태 */}
          <section className="bg-white dark:bg-[#12151C] p-5 rounded-xl border border-[#E2E6EE] dark:border-[#232936] space-y-4">
            <h2 className="text-sm font-bold text-[#0F141C] dark:text-[#F3F5F8] border-b border-[#E2E6EE] dark:border-[#232936] pb-3">
              현재 발행 및 보유 주식 수
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-3">
                <p className="text-xs font-bold text-[#4B5565] dark:text-[#94A0B8]">
                  총 발행 주식 수
                </p>
                <div>
                  <label className="block text-xs font-semibold text-[#697586] dark:text-[#94A0B8] mb-1">
                    보통주 (의결권 있음)
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={totalCommon}
                      onChange={(e) => setTotalCommon(formatNumberInput(e.target.value))}
                      placeholder="0"
                      className="w-full px-3.5 py-2.5 bg-[#F8F9FB] dark:bg-[#181C26] border border-[#E2E6EE] dark:border-[#232936] rounded-lg outline-none focus:border-[#2563EB] text-right pr-9 font-mono text-sm text-[#0F141C] dark:text-[#F3F5F8]"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[#697586] text-xs">
                      주
                    </span>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#697586] dark:text-[#94A0B8] mb-1">
                    우선주 (의결권 없음)
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={totalPreferred}
                      onChange={(e) => setTotalPreferred(formatNumberInput(e.target.value))}
                      placeholder="0"
                      className="w-full px-3.5 py-2.5 bg-[#F8F9FB] dark:bg-[#181C26] border border-[#E2E6EE] dark:border-[#232936] rounded-lg outline-none focus:border-[#2563EB] text-right pr-9 font-mono text-sm text-[#0F141C] dark:text-[#F3F5F8]"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[#697586] text-xs">
                      주
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-bold text-[#4B5565] dark:text-[#94A0B8]">
                  보유 주식 수
                </p>
                <div>
                  <label className="block text-xs font-semibold text-[#697586] dark:text-[#94A0B8] mb-1">
                    보유 보통주
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={myCommon}
                      onChange={(e) => setMyCommon(formatNumberInput(e.target.value))}
                      placeholder="0"
                      className="w-full px-3.5 py-2.5 bg-[#F8F9FB] dark:bg-[#181C26] border border-[#E2E6EE] dark:border-[#232936] rounded-lg outline-none focus:border-[#2563EB] text-right pr-9 font-mono text-sm text-[#0F141C] dark:text-[#F3F5F8]"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[#697586] text-xs">
                      주
                    </span>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#697586] dark:text-[#94A0B8] mb-1">
                    보유 우선주
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={myPreferred}
                      onChange={(e) => setMyPreferred(formatNumberInput(e.target.value))}
                      placeholder="0"
                      className="w-full px-3.5 py-2.5 bg-[#F8F9FB] dark:bg-[#181C26] border border-[#E2E6EE] dark:border-[#232936] rounded-lg outline-none focus:border-[#2563EB] text-right pr-9 font-mono text-sm text-[#0F141C] dark:text-[#F3F5F8]"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[#697586] text-xs">
                      주
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 추가 변동 입력 */}
          <section className="bg-white dark:bg-[#12151C] p-5 rounded-xl border border-[#E2E6EE] dark:border-[#232936] space-y-4">
            <h2 className="text-sm font-bold text-[#2563EB] dark:text-[#60A5FA] border-b border-[#E2E6EE] dark:border-[#232936] pb-3">
              추가 변동 시뮬레이션 (증자 · 추가 매수, 선택)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-3">
                <p className="text-xs font-bold text-[#4B5565] dark:text-[#94A0B8]">
                  추가 발행 예정 주식 수
                </p>
                <div>
                  <label className="block text-xs font-semibold text-[#697586] dark:text-[#94A0B8] mb-1">
                    추가 발행 보통주
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={newIssuedCommon}
                      onChange={(e) => setNewIssuedCommon(formatNumberInput(e.target.value))}
                      placeholder="0"
                      className="w-full px-3.5 py-2.5 bg-[#F8F9FB] dark:bg-[#181C26] border border-[#E2E6EE] dark:border-[#232936] rounded-lg outline-none focus:border-[#2563EB] text-right pr-9 font-mono text-sm text-[#0F141C] dark:text-[#F3F5F8]"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[#697586] text-xs">
                      주
                    </span>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#697586] dark:text-[#94A0B8] mb-1">
                    추가 발행 우선주
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={newIssuedPreferred}
                      onChange={(e) => setNewIssuedPreferred(formatNumberInput(e.target.value))}
                      placeholder="0"
                      className="w-full px-3.5 py-2.5 bg-[#F8F9FB] dark:bg-[#181C26] border border-[#E2E6EE] dark:border-[#232936] rounded-lg outline-none focus:border-[#2563EB] text-right pr-9 font-mono text-sm text-[#0F141C] dark:text-[#F3F5F8]"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[#697586] text-xs">
                      주
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-bold text-[#4B5565] dark:text-[#94A0B8]">
                  추가 매수 주식 수
                </p>
                <div>
                  <label className="block text-xs font-semibold text-[#697586] dark:text-[#94A0B8] mb-1">
                    추가 매수 보통주
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={newBuyCommon}
                      onChange={(e) => setNewBuyCommon(formatNumberInput(e.target.value))}
                      placeholder="0"
                      className="w-full px-3.5 py-2.5 bg-[#F8F9FB] dark:bg-[#181C26] border border-[#E2E6EE] dark:border-[#232936] rounded-lg outline-none focus:border-[#2563EB] text-right pr-9 font-mono text-sm text-[#0F141C] dark:text-[#F3F5F8]"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[#697586] text-xs">
                      주
                    </span>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#697586] dark:text-[#94A0B8] mb-1">
                    추가 매수 우선주
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={newBuyPreferred}
                      onChange={(e) => setNewBuyPreferred(formatNumberInput(e.target.value))}
                      placeholder="0"
                      className="w-full px-3.5 py-2.5 bg-[#F8F9FB] dark:bg-[#181C26] border border-[#E2E6EE] dark:border-[#232936] rounded-lg outline-none focus:border-[#2563EB] text-right pr-9 font-mono text-sm text-[#0F141C] dark:text-[#F3F5F8]"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[#697586] text-xs">
                      주
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 분석 결과 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#0F141C] dark:bg-[#12151C] rounded-xl p-5 border border-[#232936] flex flex-col justify-between min-h-[140px]">
              <div className="flex justify-between items-start gap-3">
                <div>
                  <h3 className="text-[#60A5FA] text-sm font-bold">의결권 지분율</h3>
                  <p className="text-[#94A0B8] text-xs mt-0.5">보통주 기준</p>
                </div>
                <div className="text-right">
                  <p className="text-3xl font-bold text-white font-mono tracking-tight">
                    {currentVotingEquity().toFixed(4)}
                    <span className="text-base text-[#94A0B8] ml-1">%</span>
                  </p>
                  {showExpected && (
                    <div className="mt-2 pt-2 border-t border-[#232936]">
                      <p className="text-xs text-[#94A0B8] mb-0.5">변동 후 예상</p>
                      <div className="flex items-center justify-end gap-1.5 flex-wrap">
                        <span className="text-lg font-bold text-[#93C5FD] font-mono">
                          {expectedVotingEquity().toFixed(4)}%
                        </span>
                        {votingDiff !== 0 && (
                          <span
                            className={`text-xs font-mono font-semibold px-1.5 py-0.5 rounded ${
                              votingDiff > 0
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "bg-red-500/20 text-red-300"
                            }`}
                          >
                            {votingDiff > 0 ? "+" : ""}
                            {votingDiff.toFixed(4)}%p
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-[#12151C] rounded-xl p-5 border border-[#E2E6EE] dark:border-[#232936] flex flex-col justify-between min-h-[140px]">
              <div className="flex justify-between items-start gap-3">
                <div>
                  <h3 className="text-[#0F141C] dark:text-[#F3F5F8] text-sm font-bold">
                    경제적 지분율
                  </h3>
                  <p className="text-[#697586] dark:text-[#94A0B8] text-xs mt-0.5">
                    보통주 + 우선주 전체 기준
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-3xl font-bold text-[#0F141C] dark:text-[#F3F5F8] font-mono tracking-tight">
                    {currentTotalEquity().toFixed(4)}
                    <span className="text-base text-[#697586] ml-1">%</span>
                  </p>
                  {showExpected && (
                    <div className="mt-2 pt-2 border-t border-[#E2E6EE] dark:border-[#232936]">
                      <p className="text-xs text-[#697586] dark:text-[#94A0B8] mb-0.5">
                        변동 후 예상
                      </p>
                      <div className="flex items-center justify-end gap-1.5 flex-wrap">
                        <span className="text-lg font-bold text-[#4B5565] dark:text-[#94A0B8] font-mono">
                          {expectedTotalEquity().toFixed(4)}%
                        </span>
                        {totalDiff !== 0 && (
                          <span
                            className={`text-xs font-mono font-semibold px-1.5 py-0.5 rounded ${
                              totalDiff > 0
                                ? "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400"
                                : "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400"
                            }`}
                          >
                            {totalDiff > 0 ? "+" : ""}
                            {totalDiff.toFixed(4)}%p
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
