'use client';

import { useState } from 'react';
import { Upload, Send, Activity, AlertCircle, RotateCcw, Loader2, MessageSquare, Cpu, TrendingUp, History, FileText } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import jsPDF from 'jspdf';

export default function Home() {
  const [photoPreview, setPhotoPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState(null);

  const [readingHistory, setReadingHistory] = useState([]);
  const [allExtractedReadings, setAllExtractedReadings] = useState([]);
  const [showHistory, setShowHistory] = useState(false);

  const [chatMessages, setChatMessages] = useState([
    { role: 'assistant', content: "Hi — I'm SteamIQ. Ask me anything about your Thermax Shellmax boiler. I'll answer using your O&M manual and your current operating data." },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  const handleFileSelect = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => setPhotoPreview(reader.result);
    reader.readAsDataURL(file);

    setExtracting(true);
    setResult(null);
    setExtractError(null);

    try {
      const formData = new FormData();
      formData.append('photo', file);

      const response = await fetch('https://ripe-handhelds-scholar-laundry.trycloudflare.com/api/extract', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        let errMessage = `Server returned ${response.status}`;
        try {
          const errJson = await response.json();
          errMessage = errJson.detail || errMessage;
        } catch {
          errMessage = (await response.text()) || errMessage;
        }
        throw new Error(errMessage);
      }

      const data = await response.json();
      setResult(data);

      if (data.allReadings && data.allReadings.length > 0) {
        setAllExtractedReadings(data.allReadings);
        setReadingHistory((prev) => [...prev, ...data.allReadings]);
      } else {
        setReadingHistory((prev) => [...prev, data.reading]);
      }
    } catch (err) {
      setExtractError(err.message || 'Failed to process photo. Is the backend running?');
    } finally {
      setExtracting(false);
    }

    e.target.value = '';
  };

  const handleReset = () => {
    setPhotoPreview(null);
    setResult(null);
    setExtracting(false);
    setExtractError(null);
  };

  const handleClearSession = () => {
    setPhotoPreview(null);
    setResult(null);
    setExtracting(false);
    setExtractError(null);
    setReadingHistory([]);
    setAllExtractedReadings([]);
    setShowHistory(false);
  };

  const sendMessage = async (text) => {
    const input = text.trim();
    if (!input || chatLoading) return;

    setChatMessages((prev) => [...prev, { role: 'user', content: input }]);
    setChatInput('');
    setChatLoading(true);

    try {
      const payload = { message: input };
      if (readingHistory.length > 0) {
        payload.readingHistory = readingHistory;
      }
      if (result?.reading) {
        payload.currentReading = result.reading;
      }
      if (result?.diagnosis) {
        payload.latestDiagnosis = result.diagnosis;
      }

      const response = await fetch('https://ripe-handhelds-scholar-laundry.trycloudflare.com/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error(`Server returned ${response.status}`);
      }

      const data = await response.json();
      setChatMessages((prev) => [...prev, {
        role: 'assistant',
        content: data.answer,
        pages: data.pages,
      }]);
    } catch (err) {
      setChatMessages((prev) => [...prev, {
        role: 'assistant',
        content: `Sorry, I couldn't reach the manual right now. ${err.message}`,
      }]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleSend = () => sendMessage(chatInput);
  const handleSampleClick = (question) => sendMessage(question);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const generateReport = () => {
    const doc = new jsPDF();
    const now = new Date();
    const dateStr = now.toLocaleDateString('en-NG', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    });
    const timeStr = now.toLocaleTimeString('en-NG', {
      hour: '2-digit', minute: '2-digit'
    });

    let y = 15;
    const left = 15;
    const right = 195;
    const pageW = right - left;

    const checkPage = (needed) => {
      if (y + needed > 280) {
        doc.addPage();
        y = 20;
      }
    };

    const safeTxt = (text) => {
      return (text || '')
        .replace(/₦/g, 'N')
        .replace(/→/g, '->')
        .replace(/←/g, '<-')
        .replace(/°/g, 'deg')
        .replace(/\*\*/g, '')
        .replace(/#{1,3}\s/g, '')
        .replace(/[^\x00-\x7F]/g, ' ')
        .trim();
    };

    doc.setFillColor(15, 15, 15);
    doc.rect(0, 0, 210, 38, 'F');
    doc.setFontSize(22);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(255, 255, 255);
    doc.text('SteamIQ', left, 18);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(200, 180, 100);
    doc.text('BOILER DIAGNOSTICS REPORT', left, 25);
    doc.setTextColor(180, 180, 180);
    doc.text(dateStr + '  |  ' + timeStr, left, 32);
    y = 48;

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(40, 40, 40);
    doc.text('BOILER PROFILE', left, y);
    y += 2;
    doc.setDrawColor(200, 170, 50);
    doc.line(left, y, right, y);
    y += 7;
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(80, 80, 80);
    doc.text('Thermax Shellmax SM-10  |  10 TPH  |  LPFO / Natural Gas  |  Lagos, Nigeria  |  Installed 2019', left, y);
    y += 12;

    const displayReadings = allExtractedReadings.length > 0 ? allExtractedReadings : readingHistory;

    if (displayReadings.length > 0) {
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(40, 40, 40);
      doc.text('OPERATING READINGS', left, y);
      y += 2;
      doc.setDrawColor(200, 170, 50);
      doc.line(left, y, right, y);
      y += 7;

      doc.setFillColor(240, 240, 240);
      doc.rect(left, y - 4, pageW, 8, 'F');
      doc.setFontSize(7);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(100, 100, 100);
      const colX = [left + 2, left + 28, left + 56, left + 88, left + 120, left + 148];
      const headers = ['TIME', 'PRESSURE', 'FLUE TEMP', 'FEEDWATER', 'FUEL', 'BLOWDOWN'];
      headers.forEach((h, i) => doc.text(h, colX[i], y));
      y += 6;

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      displayReadings.forEach((r, idx) => {
        checkPage(8);
        if (idx % 2 === 0) {
          doc.setFillColor(248, 248, 248);
          doc.rect(left, y - 4, pageW, 7, 'F');
        }
        const vals = [safeTxt(r.time), safeTxt(r.pressure), safeTxt(r.flueTemp), safeTxt(r.feedwaterTemp), safeTxt(r.fuel), safeTxt(r.blowdown)];
        vals.forEach((v, i) => {
          doc.setTextColor(40, 40, 40);
          doc.setFont('helvetica', 'normal');
          doc.text(v, colX[i], y);
        });
        y += 7;
      });

      if (displayReadings.length >= 2) {
        y += 3;
        const parseNum = (str) => parseFloat((str || '').replace(/[^\d.-]/g, '')) || 0;
        const flueTemps = displayReadings.map(r => parseNum(r.flueTemp));
        const flueDelta = flueTemps[flueTemps.length - 1] - flueTemps[0];
        const fuels = displayReadings.map(r => parseNum(r.fuel));
        const fuelDelta = fuels[fuels.length - 1] - fuels[0];
        doc.setFontSize(8);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(180, 130, 20);
        const parts = [];
        if (Math.abs(flueDelta) >= 10) parts.push('Flue temp ' + (flueDelta > 0 ? '+' : '') + flueDelta.toFixed(0) + 'C');
        if (Math.abs(fuelDelta) >= 3) parts.push('Fuel ' + (fuelDelta > 0 ? '+' : '') + fuelDelta.toFixed(0) + 'L');
        if (parts.length > 0) {
          doc.text('TREND: ' + parts.join('  |  ') + '  (' + safeTxt(displayReadings[0].time) + ' -> ' + safeTxt(displayReadings[displayReadings.length - 1].time) + ')', left, y);
        } else {
          doc.text('TREND: Parameters stable across all readings.', left, y);
        }
        y += 4;
      }
      y += 10;
    }

    if (result?.diagnosis) {
      checkPage(30);
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(40, 40, 40);
      doc.text('AI DIAGNOSIS', left, y);
      y += 2;
      doc.setDrawColor(200, 170, 50);
      doc.line(left, y, right, y);
      y += 8;
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(50, 50, 50);
      const cleanDiag = safeTxt(result.diagnosis);
      const diagLines = doc.splitTextToSize(cleanDiag, pageW);
      diagLines.forEach((line) => {
        checkPage(6);
        doc.text(line, left, y);
        y += 5;
      });
      y += 10;
    }

    checkPage(15);
    doc.setDrawColor(200, 200, 200);
    doc.line(left, y, right, y);
    y += 5;
    doc.setFontSize(7);
    doc.setTextColor(170, 170, 170);
    doc.text('Generated by SteamIQ | AI-powered boiler diagnostics for Nigerian manufacturing', left, y);
    y += 3.5;
    doc.text('Privacy: session-based analysis only. Raw operational data is not stored beyond this report.', left, y);
    y += 3.5;
    doc.text('Powered by Claude AI (Anthropic) with retrieval-augmented generation over the Thermax O&M manual.', left, y);

    const filename = 'SteamIQ-Report-' + now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0') + '.pdf';
    doc.save(filename);
  };

  const sessionInsights = (() => {
    if (readingHistory.length < 2) return null;
    const parseNum = (str) => parseFloat((str || '').replace(/[^\d.-]/g, '')) || 0;
    const flueTemps = readingHistory.map(r => parseNum(r.flueTemp));
    const flueDelta = flueTemps[flueTemps.length - 1] - flueTemps[0];
    const fuels = readingHistory.map(r => parseNum(r.fuel));
    const fuelDelta = fuels[fuels.length - 1] - fuels[0];
    const trends = [];
    if (Math.abs(flueDelta) >= 10) trends.push(`Flue temp ${flueDelta > 0 ? '+' : ''}${flueDelta.toFixed(0)}°C`);
    if (Math.abs(fuelDelta) >= 3) trends.push(`Fuel ${fuelDelta > 0 ? '+' : ''}${fuelDelta.toFixed(0)}L`);
    return {
      readingCount: readingHistory.length,
      spanFrom: readingHistory[0].time,
      spanTo: readingHistory[readingHistory.length - 1].time,
      trends,
    };
  })();

  const SAMPLE_QUESTIONS = readingHistory.length > 0
    ? [
        "What's my current efficiency?",
        "How do I do a chemical descaling flush?",
        "What's the blowdown procedure?",
        "What are the safety interlocks?",
      ]
    : [
        "What's the furnace purge procedure?",
        "What are the boiler safety interlocks?",
        "How do I start up the boiler?",
        "What's the blowdown procedure?",
      ];

  return (
    <main className="min-h-screen py-10 px-4">
      <div className="max-w-3xl mx-auto space-y-6">

        <div className="flex items-center justify-between fade-in fade-in-1">
          <h1 className="text-3xl font-bold tracking-tight">
            Steam<span className="logo-gradient">IQ</span>
          </h1>
          <div className="flex items-center gap-3">
            {readingHistory.length > 0 && (
              <button onClick={generateReport} className="flex items-center gap-1.5 text-xs font-medium bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 hover:border-amber-500/50 text-amber-200 rounded-lg px-3 py-1.5 transition">
                <FileText className="w-3.5 h-3.5" />
                Generate Report
              </button>
            )}
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Cpu className="w-3 h-3" />
              <span>Boiler Diagnostics</span>
            </div>
          </div>
        </div>

        <section className="bg-slate-800/40 backdrop-blur-sm border border-slate-700/60 rounded-2xl p-6 card-hover fade-in fade-in-2">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-lg font-semibold tracking-tight">Your Boiler</h2>
            <div className="flex items-center gap-2 text-xs">
              <span className="w-2 h-2 rounded-full bg-green-500 status-dot"></span>
              <span className="text-slate-400 font-medium">Active</span>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-5 text-sm">
            <div><div className="text-slate-500 text-xs mb-1 uppercase tracking-wider">Make</div><div className="font-medium">Thermax</div></div>
            <div><div className="text-slate-500 text-xs mb-1 uppercase tracking-wider">Model</div><div className="font-medium">Shellmax SM-10</div></div>
            <div><div className="text-slate-500 text-xs mb-1 uppercase tracking-wider">Capacity</div><div className="font-medium">10 TPH</div></div>
            <div><div className="text-slate-500 text-xs mb-1 uppercase tracking-wider">Fuel</div><div className="font-medium">LPFO / Natural Gas</div></div>
            <div><div className="text-slate-500 text-xs mb-1 uppercase tracking-wider">Install Year</div><div className="font-medium">2019</div></div>
            <div><div className="text-slate-500 text-xs mb-1 uppercase tracking-wider">Location</div><div className="font-medium">Lagos, Nigeria</div></div>
          </div>
        </section>

        {sessionInsights && (
          <section className="bg-gradient-to-r from-amber-500/10 to-slate-800/40 backdrop-blur-sm border border-amber-500/30 rounded-2xl p-5 fade-in">
            <div className="flex items-start gap-3">
              <div className="mt-0.5"><TrendingUp className="w-5 h-5 text-amber-400" /></div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="text-sm font-semibold text-amber-200">Session Insights</h3>
                  <span className="text-xs text-slate-500">— {sessionInsights.readingCount} readings · {sessionInsights.spanFrom} → {sessionInsights.spanTo}</span>
                </div>
                <div className="text-sm text-slate-300">
                  {sessionInsights.trends.length > 0 ? (
                    <>Trend detected: <span className="text-amber-200 font-medium">{sessionInsights.trends.join(' · ')}</span></>
                  ) : (
                    <>Operating parameters stable across session.</>
                  )}
                </div>
                <div className="text-xs text-slate-500 mt-1.5">Insights only — raw readings not persisted.</div>
              </div>
              <button onClick={handleClearSession} className="text-xs text-slate-500 hover:text-slate-300 transition" title="Clear session">Clear</button>
            </div>
          </section>
        )}

        <section className="bg-slate-800/40 backdrop-blur-sm border border-slate-700/60 rounded-2xl p-6 card-hover fade-in fade-in-3">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Today's Reading</h2>
              <p className="text-sm text-slate-400 mt-0.5">Upload a photo of your logbook page</p>
            </div>
            <div className="flex items-center gap-2">
              {readingHistory.length > 0 && (
                <button onClick={() => setShowHistory(!showHistory)} className="text-xs text-slate-400 hover:text-amber-400 flex items-center gap-1.5 transition px-3 py-1.5 rounded-lg hover:bg-slate-700/40">
                  <History className="w-3 h-3" />
                  {showHistory ? 'Hide' : 'History'} ({readingHistory.length})
                </button>
              )}
              {(photoPreview || result || extractError) && (
                <button onClick={handleReset} className="text-xs text-slate-400 hover:text-amber-400 flex items-center gap-1.5 transition px-3 py-1.5 rounded-lg hover:bg-slate-700/40">
                  <RotateCcw className="w-3 h-3" />
                  New Upload
                </button>
              )}
            </div>
          </div>

          {showHistory && readingHistory.length > 0 && (
            <div className="mb-5 bg-slate-900/50 border border-slate-700/40 rounded-xl p-4">
              <div className="text-xs text-slate-500 uppercase tracking-wider mb-3">Session History</div>
              <div className="space-y-2 max-h-48 overflow-y-auto chat-scroll pr-2">
                {readingHistory.map((r, i) => (
                  <div key={i} className="text-xs flex items-center gap-3 text-slate-400 font-mono">
                    <span className="text-amber-400/80 w-12">{r.time}</span>
                    <span>P:{r.pressure}</span>
                    <span>Flue:{r.flueTemp}</span>
                    <span>Feed:{r.feedwaterTemp}</span>
                    <span>Fuel:{r.fuel}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!photoPreview ? (
            <label htmlFor="logbook-upload" className="upload-zone block border-2 border-dashed border-slate-600/60 rounded-xl p-10 text-center hover:border-amber-400/60 cursor-pointer mb-6">
              <Upload className="w-10 h-10 mx-auto mb-3 text-slate-500" />
              <div className="text-sm text-slate-300 font-medium">Drop photo here or click to browse</div>
              <div className="text-xs text-slate-500 mt-1">JPG, PNG, or HEIC up to 10MB</div>
              <input id="logbook-upload" type="file" accept="image/*" onChange={handleFileSelect} className="hidden" />
            </label>
          ) : (
            <div className="mb-6 rounded-xl overflow-hidden border border-slate-700/60 bg-slate-900/50">
              <img src={photoPreview} alt="Logbook" className="w-full max-h-72 object-contain" />
            </div>
          )}

          {extracting && (
            <div className="flex items-center gap-3 bg-slate-900/40 border border-slate-700/40 rounded-xl p-4 mb-6">
              <Loader2 className="w-5 h-5 text-amber-400 animate-spin shrink-0" />
              <div>
                <div className="text-sm text-slate-200 font-medium">Reading logbook with Claude vision</div>
                <div className="text-xs text-slate-500 mt-0.5">Extracting all readings from page...</div>
              </div>
            </div>
          )}

          {extractError && (
            <div className="bg-amber-900/20 border border-amber-700/40 rounded-xl p-4 mb-6">
              <div className="text-sm text-amber-300 font-semibold mb-1">Couldn't read this image</div>
              <div className="text-xs text-amber-400/80 leading-relaxed">{extractError}</div>
            </div>
          )}

          {result && (
            <div className="fade-in">
              {allExtractedReadings.length > 1 && (
                <div className="mb-6">
                  <div className="flex items-center gap-2 mb-3 text-sm text-slate-400">
                    <Activity className="w-4 h-4" />
                    <span className="font-medium">All Extracted Readings ({allExtractedReadings.length} rows)</span>
                  </div>
                  <div className="bg-slate-900/40 border border-slate-700/40 rounded-xl p-4 overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-slate-500 uppercase tracking-wider">
                          <th className="text-left pb-2 pr-3">Time</th>
                          <th className="text-left pb-2 pr-3">Pressure</th>
                          <th className="text-left pb-2 pr-3">Flue Temp</th>
                          <th className="text-left pb-2 pr-3">Feedwater</th>
                          <th className="text-left pb-2 pr-3">Fuel</th>
                          <th className="text-left pb-2">Blowdown</th>
                        </tr>
                      </thead>
                      <tbody className="text-sm">
                        {allExtractedReadings.map((r, i) => {
                          const parseFlue = parseFloat((r.flueTemp || '').replace(/[^\d.-]/g, '')) || 0;
                          const parseFeed = parseFloat((r.feedwaterTemp || '').replace(/[^\d.-]/g, '')) || 0;
                          return (
                            <tr key={i} className="border-t border-slate-800/50">
                              <td className="py-1.5 pr-3 text-amber-400/80 font-mono">{r.time}</td>
                              <td className="py-1.5 pr-3">{r.pressure}</td>
                              <td className={`py-1.5 pr-3 font-semibold ${parseFlue > 250 ? 'text-amber-400' : ''}`}>{r.flueTemp}</td>
                              <td className={`py-1.5 pr-3 font-semibold ${parseFeed < 70 ? 'text-amber-400' : ''}`}>{r.feedwaterTemp}</td>
                              <td className="py-1.5 pr-3">{r.fuel}</td>
                              <td className="py-1.5">{r.blowdown}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {allExtractedReadings.length <= 1 && (
                <div className="mb-6">
                  <div className="flex items-center gap-2 mb-3 text-sm text-slate-400">
                    <Activity className="w-4 h-4" />
                    <span className="font-medium">Latest Reading</span>
                  </div>
                  <div className="grid grid-cols-2 gap-5 text-sm bg-slate-900/40 border border-slate-700/40 rounded-xl p-5">
                    <div><div className="text-slate-500 text-xs mb-1 uppercase tracking-wider">Time</div><div className="font-semibold">{result.reading.time}</div></div>
                    <div><div className="text-slate-500 text-xs mb-1 uppercase tracking-wider">Steam Pressure</div><div className="font-semibold">{result.reading.pressure}</div></div>
                    <div><div className="text-slate-500 text-xs mb-1 uppercase tracking-wider">Flue Gas Temp</div><div className={`font-semibold ${result.flueTempAlert ? "text-amber-400" : ""}`}>{result.reading.flueTemp}</div></div>
                    <div><div className="text-slate-500 text-xs mb-1 uppercase tracking-wider">Feedwater Temp</div><div className={`font-semibold ${result.feedwaterAlert ? "text-amber-400" : ""}`}>{result.reading.feedwaterTemp}</div></div>
                    <div><div className="text-slate-500 text-xs mb-1 uppercase tracking-wider">Fuel Consumed</div><div className="font-semibold">{result.reading.fuel}</div></div>
                    <div><div className="text-slate-500 text-xs mb-1 uppercase tracking-wider">Blowdown</div><div className="font-semibold">{result.reading.blowdown}</div></div>
                  </div>
                </div>
              )}

              <div className="diagnosis-panel pl-5 py-2">
                <div className="flex items-center gap-2 mb-2 text-sm text-amber-400">
                  <AlertCircle className="w-4 h-4" />
                  <span className="font-semibold">Diagnosis</span>
                </div>
                <div className="text-sm text-slate-300 leading-relaxed prose prose-sm prose-invert max-w-none">
                  <ReactMarkdown
                    components={{
                      p: ({children}) => <p className="mb-2 last:mb-0">{children}</p>,
                      strong: ({children}) => <strong className="text-amber-300">{children}</strong>,
                      ol: ({children}) => <ol className="list-decimal ml-5 mb-2 space-y-1">{children}</ol>,
                      ul: ({children}) => <ul className="list-disc ml-5 mb-2 space-y-1">{children}</ul>,
                      li: ({children}) => <li>{children}</li>,
                    }}
                  >
                    {result.diagnosis}
                  </ReactMarkdown>
                </div>
              </div>
            </div>
          )}
        </section>

        <section className="bg-slate-800/40 backdrop-blur-sm border border-slate-700/60 rounded-2xl p-6 card-hover fade-in fade-in-4">
          <div className="flex items-center gap-2 mb-5">
            <MessageSquare className="w-5 h-5 text-amber-400" />
            <h2 className="text-lg font-semibold tracking-tight">Ask Your Boiler</h2>
            {readingHistory.length > 0 && (
              <span className="ml-auto text-xs text-amber-400/70 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"></span>
                Aware of your readings
              </span>
            )}
          </div>

          <div className="chat-scroll space-y-3 mb-4 max-h-96 overflow-y-auto pr-2">
            {chatMessages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`${msg.role === 'user' ? 'bg-amber-500/15 border-amber-500/30' : 'bg-slate-700/40 border-slate-600/50'} border rounded-2xl px-4 py-3 text-sm max-w-[85%]`}>
                  {msg.role === 'user' ? (
                    <div>{msg.content}</div>
                  ) : (
                    <div className="prose prose-sm prose-invert max-w-none [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
                      <ReactMarkdown
                        components={{
                          h1: ({children}) => <div className="font-semibold text-base mb-2">{children}</div>,
                          h2: ({children}) => <div className="font-semibold text-sm mb-2 mt-3">{children}</div>,
                          h3: ({children}) => <div className="font-semibold text-sm mb-1 mt-2">{children}</div>,
                          p: ({children}) => <p className="mb-2 last:mb-0 leading-relaxed">{children}</p>,
                          strong: ({children}) => <strong className="font-semibold text-amber-300">{children}</strong>,
                          ol: ({children}) => <ol className="list-decimal ml-5 mb-2 space-y-1">{children}</ol>,
                          ul: ({children}) => <ul className="list-disc ml-5 mb-2 space-y-1">{children}</ul>,
                          li: ({children}) => <li className="leading-relaxed">{children}</li>,
                          code: ({children}) => <code className="bg-slate-900/60 px-1 py-0.5 rounded text-amber-200 text-xs">{children}</code>,
                        }}
                      >
                        {msg.content}
                      </ReactMarkdown>
                    </div>
                  )}
                  {msg.pages && msg.pages.length > 0 && (
                    <div className="mt-3 pt-2 border-t border-slate-600/40 text-xs text-slate-400">
                      <span className="text-slate-500">Sources: </span>
                      {msg.pages.map(p => `Page ${p}`).join(', ')}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {chatLoading && (
              <div className="flex justify-start">
                <div className="bg-slate-700/40 border border-slate-600/50 rounded-2xl px-4 py-3 text-sm">
                  <span className="inline-flex gap-1.5">
                    <span className="w-2 h-2 bg-amber-400/70 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
                    <span className="w-2 h-2 bg-amber-400/70 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
                    <span className="w-2 h-2 bg-amber-400/70 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
                  </span>
                </div>
              </div>
            )}
          </div>

          {chatMessages.length <= 1 && (
            <div className="mb-3 flex flex-wrap gap-2">
              <span className="text-xs text-slate-500 self-center mr-1">Try:</span>
              {SAMPLE_QUESTIONS.map((q) => (
                <button key={q} onClick={() => handleSampleClick(q)} disabled={chatLoading} className="text-xs bg-slate-700/40 hover:bg-amber-500/15 hover:border-amber-400/40 border border-slate-600/50 rounded-full px-3 py-1.5 text-slate-300 hover:text-amber-200 transition disabled:opacity-50 disabled:cursor-not-allowed">
                  {q}
                </button>
              ))}
            </div>
          )}

          <div className="flex gap-2">
            <input type="text" value={chatInput} onChange={(e) => setChatInput(e.target.value)} onKeyDown={handleKeyDown} placeholder={readingHistory.length > 0 ? "Ask about your readings or the manual..." : "Ask about purge, blowdown, interlocks..."} disabled={chatLoading} className="flex-1 bg-slate-900/60 border border-slate-700/60 rounded-xl px-4 py-2.5 text-sm focus:border-amber-400/60 focus:bg-slate-900/80 disabled:opacity-50 transition" />
            <button onClick={handleSend} disabled={chatLoading || !chatInput.trim()} className="send-btn disabled:bg-slate-700 disabled:bg-none disabled:cursor-not-allowed disabled:shadow-none text-slate-900 rounded-xl px-4 py-2.5">
              <Send className="w-4 h-4" />
            </button>
          </div>
        </section>

        <div className="text-center text-xs text-slate-600 pt-4 fade-in fade-in-4">
          SteamIQ · Built for Nigerian manufacturing
        </div>

      </div>
    </main>
  );
}