import React, { useState } from 'react';
import {
  ChartData,
  ConditionTreeNode,
  ConditionType,
  LeafConditionNode,
  RuleMeta,
} from '../types/astro';
import {
  evaluateCondition,
  NAKSHATRA_NAMES,
  SIGN_NAMES,
  VARGA_DIVISORS,
} from '../lib/astroEngine';
import { Plus, Trash2, CheckCircle2, XCircle, Sparkles, Layers, Sliders } from 'lucide-react';

interface Props {
  chartData: ChartData;
  onSaveRule: (rule: RuleMeta) => void;
  existingRules: RuleMeta[];
}

const CONDITION_TYPE_LABELS: Record<ConditionType, string> = {
  planet_in_house: 'Planet in House (Bhava)',
  planet_in_sign: 'Planet in Zodiac Sign',
  planet_in_nakshatra: 'Planet in Nakshatra',
  planet_in_pada: 'Planet in Nakshatra Pada',
  planet_state: 'Planet Dignity / State',
  retrograde: 'Retrograde Planet Status',
  aspect: 'Vedic Aspect (Drishti)',
  house_lord: 'House Lord Placement',
  kp_sublord: 'KP Sublord (Cusp / Planet)',
  kp_significator: 'KP House Significator',
  yoga: 'Classical Vedic Yoga',
};

const PLANET_NAMES = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu', 'Ascendant'];

export const RuleBuilder: React.FC<Props> = ({ chartData, onSaveRule, existingRules }) => {
  const [ruleName, setRuleName] = useState('');
  const [category, setCategory] = useState<RuleMeta['category']>('Career & Wealth');
  const [sentiment, setSentiment] = useState<RuleMeta['sentiment']>('positive');
  const [strength, setStrength] = useState(85);
  const [summary, setSummary] = useState('');

  // Condition tree state
  const [tree, setTree] = useState<ConditionTreeNode>({
    type: 'AND',
    children: [
      {
        type: 'LEAF',
        conditionType: 'planet_in_house',
        params: { planet: 'Jupiter', house: 9 },
        varga: 'D1',
      },
    ],
  });

  const [savedSuccess, setSavedSuccess] = useState(false);

  // Evaluate against current active chart
  const isPassing = evaluateCondition(tree, chartData);

  const updateLeaf = (path: number[], updatedLeaf: LeafConditionNode) => {
    const clone = JSON.parse(JSON.stringify(tree));
    let curr: any = clone;
    for (let i = 0; i < path.length - 1; i++) {
      curr = curr.children[path[i]];
    }
    curr.children[path[path.length - 1]] = updatedLeaf;
    setTree(clone);
  };

  const removeNode = (path: number[]) => {
    const clone = JSON.parse(JSON.stringify(tree));
    let curr: any = clone;
    for (let i = 0; i < path.length - 1; i++) {
      curr = curr.children[path[i]];
    }
    curr.children.splice(path[path.length - 1], 1);
    setTree(clone);
  };

  const addLeafChild = (targetPath: number[] = []) => {
    const clone = JSON.parse(JSON.stringify(tree));
    let curr: any = clone;
    for (const p of targetPath) {
      curr = curr.children[p];
    }
    if (curr.type === 'AND' || curr.type === 'OR') {
      curr.children.push({
        type: 'LEAF',
        conditionType: 'planet_in_house',
        params: { planet: 'Sun', house: 1 },
        varga: 'D1',
      });
    }
    setTree(clone);
  };

  const addGroupChild = (targetPath: number[] = [], groupType: 'AND' | 'OR' = 'AND') => {
    const clone = JSON.parse(JSON.stringify(tree));
    let curr: any = clone;
    for (const p of targetPath) {
      curr = curr.children[p];
    }
    if (curr.type === 'AND' || curr.type === 'OR') {
      curr.children.push({
        type: groupType,
        children: [
          {
            type: 'LEAF',
            conditionType: 'planet_state',
            params: { planet: 'Jupiter', state: 'exalted' },
            varga: 'D1',
          },
        ],
      });
    }
    setTree(clone);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim()) return;

    const newRule: RuleMeta = {
      id: `rule-custom-${Date.now()}`,
      name: ruleName.trim(),
      category,
      sentiment,
      strength,
      summary: summary.trim() || `Custom astrological rule matching ${ruleName.trim()}`,
      condition_tree: tree,
    };

    onSaveRule(newRule);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
    setRuleName('');
    setSummary('');
  };

  // Helper to render condition node form
  const renderConditionNode = (node: ConditionTreeNode, path: number[] = []) => {
    if (node.type === 'AND' || node.type === 'OR') {
      return (
        <div
          key={path.join('-')}
          className="rounded-xl border border-slate-700 bg-slate-900/90 p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className={`px-2.5 py-1 rounded text-xs font-bold ${
                node.type === 'AND' ? 'bg-indigo-600 text-white' : 'bg-amber-600 text-white'
              }`}>
                {node.type} GATE
              </span>
              <span className="text-xs text-slate-400">
                {node.type === 'AND' ? 'All conditions below must pass' : 'At least one condition must pass'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => addLeafChild(path)}
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 border border-slate-700 font-medium"
              >
                <Plus size={13} /> Add Condition
              </button>
              <button
                type="button"
                onClick={() => addGroupChild(path, node.type === 'AND' ? 'OR' : 'AND')}
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 border border-slate-700 font-medium"
              >
                <Layers size={13} /> Add Group
              </button>
              {path.length > 0 && (
                <button
                  type="button"
                  onClick={() => removeNode(path)}
                  className="p-1 text-rose-400 hover:text-rose-300"
                  title="Delete branch"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          </div>

          <div className="pl-3 border-l-2 border-slate-700 space-y-3">
            {node.children.map((child, idx) => renderConditionNode(child, [...path, idx]))}
          </div>
        </div>
      );
    }

    // Leaf node form
    const leaf = node as LeafConditionNode;
    return (
      <div
        key={path.join('-')}
        className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5 flex flex-wrap items-center gap-3"
      >
        {/* Varga Target */}
        <div className="flex items-center gap-1 text-xs">
          <span className="text-slate-400">Chart:</span>
          <select
            value={leaf.varga || 'D1'}
            onChange={(e) => updateLeaf(path, { ...leaf, varga: e.target.value })}
            className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-200"
          >
            {Object.keys(VARGA_DIVISORS).map((v) => (
              <option key={v} value={v}>
                {v} {v === 'D1' ? '(Rashi)' : v === 'D9' ? '(Navamsha)' : v === 'D10' ? '(Dashamsha)' : ''}
              </option>
            ))}
          </select>
        </div>

        {/* Condition Type */}
        <select
          value={leaf.conditionType}
          onChange={(e) =>
            updateLeaf(path, {
              ...leaf,
              conditionType: e.target.value as ConditionType,
              params: {},
            })
          }
          className="rounded bg-slate-900 border border-slate-700 px-2.5 py-1 text-xs text-sky-400 font-semibold"
        >
          {Object.entries(CONDITION_TYPE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>

        {/* Parameter inputs based on condition type */}
        {leaf.conditionType === 'planet_in_house' && (
          <div className="flex items-center gap-2 text-xs">
            <select
              value={leaf.params.planet || 'Sun'}
              onChange={(e) =>
                updateLeaf(path, { ...leaf, params: { ...leaf.params, planet: e.target.value } })
              }
              className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-200"
            >
              {PLANET_NAMES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <span className="text-slate-400">in House</span>
            <select
              value={leaf.params.house || 1}
              onChange={(e) =>
                updateLeaf(path, { ...leaf, params: { ...leaf.params, house: parseInt(e.target.value, 10) } })
              }
              className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-200"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                <option key={h} value={h}>House {h}</option>
              ))}
            </select>
          </div>
        )}

        {leaf.conditionType === 'planet_in_sign' && (
          <div className="flex items-center gap-2 text-xs">
            <select
              value={leaf.params.planet || 'Sun'}
              onChange={(e) =>
                updateLeaf(path, { ...leaf, params: { ...leaf.params, planet: e.target.value } })
              }
              className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-200"
            >
              {PLANET_NAMES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <span className="text-slate-400">in Sign</span>
            <select
              value={leaf.params.sign || 'Aries'}
              onChange={(e) =>
                updateLeaf(path, { ...leaf, params: { ...leaf.params, sign: e.target.value } })
              }
              className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-200"
            >
              {SIGN_NAMES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        )}

        {leaf.conditionType === 'planet_in_nakshatra' && (
          <div className="flex items-center gap-2 text-xs">
            <select
              value={leaf.params.planet || 'Moon'}
              onChange={(e) =>
                updateLeaf(path, { ...leaf, params: { ...leaf.params, planet: e.target.value } })
              }
              className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-200"
            >
              {PLANET_NAMES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <span className="text-slate-400">in</span>
            <select
              value={leaf.params.nakshatra || 'Rohini'}
              onChange={(e) =>
                updateLeaf(path, { ...leaf, params: { ...leaf.params, nakshatra: e.target.value } })
              }
              className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-200"
            >
              {NAKSHATRA_NAMES.map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>
        )}

        {leaf.conditionType === 'planet_state' && (
          <div className="flex items-center gap-2 text-xs">
            <select
              value={leaf.params.planet || 'Jupiter'}
              onChange={(e) =>
                updateLeaf(path, { ...leaf, params: { ...leaf.params, planet: e.target.value } })
              }
              className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-200"
            >
              {PLANET_NAMES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <span className="text-slate-400">is</span>
            <select
              value={leaf.params.state || 'exalted'}
              onChange={(e) =>
                updateLeaf(path, { ...leaf, params: { ...leaf.params, state: e.target.value } })
              }
              className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-200"
            >
              <option value="exalted">Exalted (Uccha)</option>
              <option value="debilitated">Debilitated (Neecha)</option>
              <option value="own_sign">Own Sign (Swakshetra)</option>
            </select>
          </div>
        )}

        {leaf.conditionType === 'retrograde' && (
          <div className="flex items-center gap-2 text-xs">
            <select
              value={leaf.params.planet || 'Saturn'}
              onChange={(e) =>
                updateLeaf(path, { ...leaf, params: { ...leaf.params, planet: e.target.value } })
              }
              className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-200"
            >
              {['Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'].map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <span className="text-amber-400 font-semibold">is Retrograde (Vakri)</span>
          </div>
        )}

        {leaf.conditionType === 'aspect' && (
          <div className="flex items-center gap-2 text-xs">
            <select
              value={leaf.params.aspecting_planet || 'Mars'}
              onChange={(e) =>
                updateLeaf(path, { ...leaf, params: { ...leaf.params, aspecting_planet: e.target.value } })
              }
              className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-200"
            >
              {PLANET_NAMES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <span className="text-slate-400">aspects</span>
            <select
              value={leaf.params.aspected_planet || 'Saturn'}
              onChange={(e) =>
                updateLeaf(path, { ...leaf, params: { ...leaf.params, aspected_planet: e.target.value } })
              }
              className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-200"
            >
              {PLANET_NAMES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
        )}

        {leaf.conditionType === 'house_lord' && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-400">Lord of House</span>
            <select
              value={leaf.params.lord_of_house || 10}
              onChange={(e) =>
                updateLeaf(path, { ...leaf, params: { ...leaf.params, lord_of_house: parseInt(e.target.value, 10) } })
              }
              className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-200"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                <option key={h} value={h}>House {h}</option>
              ))}
            </select>
            <span className="text-slate-400">placed in</span>
            <select
              value={leaf.params.placed_in_house || 1}
              onChange={(e) =>
                updateLeaf(path, { ...leaf, params: { ...leaf.params, placed_in_house: parseInt(e.target.value, 10) } })
              }
              className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-200"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                <option key={h} value={h}>House {h}</option>
              ))}
            </select>
          </div>
        )}

        {leaf.conditionType === 'kp_sublord' && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-400">House Cusp</span>
            <select
              value={leaf.params.number || 10}
              onChange={(e) =>
                updateLeaf(path, { ...leaf, params: { ...leaf.params, number: parseInt(e.target.value, 10), target: 'cusp' } })
              }
              className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-200"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                <option key={h} value={h}>Cusp {h}</option>
              ))}
            </select>
            <span className="text-slate-400">Sublord is</span>
            <select
              value={leaf.params.sub_lord || 'Jupiter'}
              onChange={(e) =>
                updateLeaf(path, { ...leaf, params: { ...leaf.params, sub_lord: e.target.value } })
              }
              className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-200"
            >
              {PLANET_NAMES.slice(0, 9).map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
        )}

        {leaf.conditionType === 'kp_significator' && (
          <div className="flex items-center gap-2 text-xs">
            <select
              value={leaf.params.planet || 'Sun'}
              onChange={(e) =>
                updateLeaf(path, { ...leaf, params: { ...leaf.params, planet: e.target.value } })
              }
              className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-200"
            >
              {PLANET_NAMES.slice(0, 9).map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <span className="text-slate-400">signifies House</span>
            <select
              value={leaf.params.house || 10}
              onChange={(e) =>
                updateLeaf(path, { ...leaf, params: { ...leaf.params, house: parseInt(e.target.value, 10) } })
              }
              className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-200"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                <option key={h} value={h}>House {h}</option>
              ))}
            </select>
          </div>
        )}

        {leaf.conditionType === 'yoga' && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-400">Vedic Yoga:</span>
            <select
              value={leaf.params.yoga_name || 'gaja kesari'}
              onChange={(e) =>
                updateLeaf(path, { ...leaf, params: { ...leaf.params, yoga_name: e.target.value } })
              }
              className="rounded bg-slate-900 border border-slate-700 px-2.5 py-1 text-xs text-yellow-400 font-semibold"
            >
              <option value="gaja kesari">Gaja Kesari Yoga (Jupiter in Kendra from Moon)</option>
              <option value="budhaditya">Budhaditya Yoga (Sun & Mercury Conjunction)</option>
              <option value="ruchaka">Ruchaka Yoga (Mars Kendra & Exalted/Own)</option>
              <option value="hamsa">Hamsa Yoga (Jupiter Kendra & Exalted/Own)</option>
              <option value="malavya">Malavya Yoga (Venus Kendra & Exalted/Own)</option>
              <option value="sasa">Sasa Yoga (Saturn Kendra & Exalted/Own)</option>
              <option value="bhadra">Bhadra Yoga (Mercury Kendra & Exalted/Own)</option>
              <option value="dhana">Dhana Yoga (Wealth Houses Combination)</option>
            </select>
          </div>
        )}

        {/* Delete condition */}
        <button
          type="button"
          onClick={() => removeNode(path)}
          className="p-1 text-slate-500 hover:text-rose-400 ml-auto"
          title="Remove condition"
        >
          <Trash2 size={13} />
        </button>
      </div>
    );
  };

  return (
    <div className="w-full space-y-6">
      {/* Live Chart Status Banner */}
      <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/80 p-4">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-lg ${isPassing ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-800 text-slate-400'}`}>
            {isPassing ? <CheckCircle2 size={20} /> : <XCircle size={20} />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-100">Live Rule Evaluation on Active Chart</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                isPassing
                  ? 'bg-emerald-950/60 text-emerald-300 border-emerald-800/80'
                  : 'bg-rose-950/60 text-rose-300 border-rose-800/80'
              }`}>
                {isPassing ? 'PASSED / MATCHED' : 'NOT MATCHED'}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Tested in real-time against active natal & divisional planetary coordinates.
            </p>
          </div>
        </div>
      </div>

      {/* Visual Condition Builder Canvas */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/90 shadow-xl p-5 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            <Sliders size={16} className="text-sky-400" /> Astrological Logic Gate Tree (AND / OR)
          </h3>
          <span className="text-xs text-slate-400 font-mono">11 Condition Checkers Supported</span>
        </div>

        {renderConditionNode(tree)}
      </div>

      {/* Rule Metadata Form */}
      <form onSubmit={handleSave} className="rounded-xl border border-slate-800 bg-slate-900/90 shadow-xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2 border-b border-slate-800 pb-3">
          <Sparkles size={16} className="text-yellow-400" /> Save as Prediction Rule
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Rule Name *</label>
            <input
              type="text"
              required
              value={ruleName}
              onChange={(e) => setRuleName(e.target.value)}
              placeholder="e.g. 10th Lord Career Zenith"
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as any)}
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
            >
              <option value="Career & Wealth">Career & Wealth</option>
              <option value="Marriage & Relationships">Marriage & Relationships</option>
              <option value="Health & Longevity">Health & Longevity</option>
              <option value="Spirituality & Mind">Spirituality & Mind</option>
              <option value="Education & Intellect">Education & Intellect</option>
              <option value="General Life">General Life</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Sentiment</label>
            <select
              value={sentiment}
              onChange={(e) => setSentiment(e.target.value as any)}
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
            >
              <option value="positive">Auspicious (Positive)</option>
              <option value="negative">Challenging (Negative)</option>
              <option value="neutral">Neutral / Mixed</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Strength Rating: <span className="text-sky-400 font-bold">{strength}%</span>
            </label>
            <input
              type="range"
              min="10"
              max="100"
              value={strength}
              onChange={(e) => setStrength(parseInt(e.target.value, 10))}
              className="w-full mt-2 accent-blue-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1">Interpretation & Prediction Summary</label>
          <textarea
            rows={2}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Explain the astrological interpretation when this condition is satisfied..."
            className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex items-center justify-between pt-2">
          {savedSuccess ? (
            <span className="text-xs text-emerald-400 font-medium flex items-center gap-1.5">
              <CheckCircle2 size={14} /> Rule successfully saved to prediction engine!
            </span>
          ) : (
            <span className="text-xs text-slate-500 font-mono">
              Total active rules: {existingRules.length}
            </span>
          )}

          <button
            type="submit"
            className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-all shadow-md shadow-blue-600/20"
          >
            Save Rule to Engine
          </button>
        </div>
      </form>
    </div>
  );
};
