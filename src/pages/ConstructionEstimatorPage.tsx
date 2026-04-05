import { useState, useCallback } from 'react';
import {
  DollarSign,
  Home,
  Layers,
  MapPin,
  Star,
  CheckSquare,
  Zap,
  Clock,
  AlertTriangle,
  ThumbsUp,
  Info,
  ChevronDown,
  ChevronUp,
} from 'react-feather';
import './ConstructionEstimatorPage.scss';

const LOCAL_RELAY_SERVER_URL: string =
  process.env.REACT_APP_LOCAL_RELAY_SERVER_URL || '';

const OPENAI_API_KEY: string = process.env.REACT_APP_OPENAI_API_KEY || '';

const US_STATES = [
  'Alabama','Alaska','Arizona','Arkansas','California','Colorado','Connecticut',
  'Delaware','Florida','Georgia','Hawaii','Idaho','Illinois','Indiana','Iowa',
  'Kansas','Kentucky','Louisiana','Maine','Maryland','Massachusetts','Michigan',
  'Minnesota','Mississippi','Missouri','Montana','Nebraska','Nevada',
  'New Hampshire','New Jersey','New Mexico','New York','North Carolina',
  'North Dakota','Ohio','Oklahoma','Oregon','Pennsylvania','Rhode Island',
  'South Carolina','South Dakota','Tennessee','Texas','Utah','Vermont',
  'Virginia','Washington','West Virginia','Wisconsin','Wyoming','Washington D.C.',
];

const PROJECT_TYPES = [
  'New Single Family Home',
  'New Multi-Family Home',
  'Home Addition / Extension',
  'Full Home Renovation',
  'Kitchen Remodel',
  'Bathroom Remodel',
  'Basement Finish',
  'Commercial Office Build-Out',
  'Retail Space',
  'Warehouse / Industrial',
  'Restaurant / Food Service',
  'Medical / Healthcare Facility',
  'Garage / Accessory Structure',
  'Custom / Other',
];

const WORK_ITEMS = [
  { id: 'site_work', label: 'Site Work & Demolition', icon: '🏗️' },
  { id: 'foundation', label: 'Foundation & Concrete', icon: '🪨' },
  { id: 'framing', label: 'Framing & Structure', icon: '🪵' },
  { id: 'roofing', label: 'Roofing', icon: '🏠' },
  { id: 'exterior', label: 'Exterior (Siding, Windows, Doors)', icon: '🪟' },
  { id: 'plumbing', label: 'Plumbing', icon: '🔧' },
  { id: 'electrical', label: 'Electrical', icon: '⚡' },
  { id: 'hvac', label: 'HVAC / Mechanical', icon: '❄️' },
  { id: 'insulation', label: 'Insulation', icon: '🧱' },
  { id: 'drywall', label: 'Drywall & Plastering', icon: '🏗️' },
  { id: 'flooring', label: 'Flooring', icon: '🔲' },
  { id: 'trim', label: 'Interior Trim & Millwork', icon: '🪚' },
  { id: 'kitchen', label: 'Kitchen & Cabinetry', icon: '🍳' },
  { id: 'bathrooms', label: 'Bathrooms & Fixtures', icon: '🚿' },
  { id: 'painting', label: 'Painting & Finishes', icon: '🎨' },
  { id: 'landscaping', label: 'Landscaping & Hardscaping', icon: '🌳' },
];

const QUALITY_LEVELS = [
  {
    id: 'budget',
    label: 'Budget',
    description: 'Cost-effective materials, standard finishes',
    color: '#4CAF50',
    stars: 1,
  },
  {
    id: 'standard',
    label: 'Standard',
    description: 'Mid-range materials, quality craftsmanship',
    color: '#2196F3',
    stars: 2,
  },
  {
    id: 'premium',
    label: 'Premium',
    description: 'High-end materials, superior finishes',
    color: '#9C27B0',
    stars: 3,
  },
  {
    id: 'luxury',
    label: 'Luxury',
    description: 'Top-tier materials, custom everything',
    color: '#FF9800',
    stars: 4,
  },
];

interface EstimateCategory {
  name: string;
  min: number;
  max: number;
  percentage: number;
  description: string;
}

interface EstimateResult {
  totalMin: number;
  totalMax: number;
  currency: string;
  pricePerSqftMin: number;
  pricePerSqftMax: number;
  timeline: {
    minMonths: number;
    maxMonths: number;
    description: string;
  };
  categories: EstimateCategory[];
  assumptions: string[];
  recommendations: string[];
  riskFactors: string[];
  confidenceLevel: string;
  notes: string;
}

interface ProjectForm {
  projectName: string;
  projectType: string;
  squareFootage: string;
  stories: string;
  state: string;
  city: string;
  zipCode: string;
  qualityLevel: string;
  workItems: string[];
  bedrooms: string;
  bathrooms: string;
  additionalDetails: string;
  timeline: string;
}

const ESTIMATOR_SYSTEM_PROMPT = `You are an expert construction cost estimator with 20+ years of experience in residential and commercial construction across the United States. Your estimates are based on current 2024-2025 market rates.

When given project details, return a detailed cost estimate as a JSON object with this exact structure:
{
  "totalMin": <number>,
  "totalMax": <number>,
  "currency": "USD",
  "pricePerSqftMin": <number>,
  "pricePerSqftMax": <number>,
  "timeline": {
    "minMonths": <number>,
    "maxMonths": <number>,
    "description": "<string>"
  },
  "categories": [
    {
      "name": "<category name>",
      "min": <number>,
      "max": <number>,
      "percentage": <number 0-100>,
      "description": "<brief description>"
    }
  ],
  "assumptions": ["<assumption 1>", "<assumption 2>"],
  "recommendations": ["<recommendation 1>", "<recommendation 2>"],
  "riskFactors": ["<risk factor 1>"],
  "confidenceLevel": "<Low|Medium|High>",
  "notes": "<any important notes>"
}

Guidelines:
- Provide realistic ranges based on quality level, location, and scope
- Budget = 20-30% below national average, Standard = national average, Premium = 30-50% above average, Luxury = 50-100%+ above average
- Account for regional cost differences (NYC/SF are 50-80% higher than Midwest)
- Include all relevant trade categories for the selected work items
- Percentages in categories should roughly sum to 100
- Be specific and professional`;

export function ConstructionEstimatorPage() {
  const [form, setForm] = useState<ProjectForm>({
    projectName: '',
    projectType: '',
    squareFootage: '',
    stories: '1',
    state: '',
    city: '',
    zipCode: '',
    qualityLevel: 'standard',
    workItems: [],
    bedrooms: '',
    bathrooms: '',
    additionalDetails: '',
    timeline: '',
  });

  const [estimate, setEstimate] = useState<EstimateResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedSection, setExpandedSection] = useState<string | null>('assumptions');

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    }).format(value);

  const toggleWorkItem = useCallback((itemId: string) => {
    setForm((prev) => ({
      ...prev,
      workItems: prev.workItems.includes(itemId)
        ? prev.workItems.filter((id) => id !== itemId)
        : [...prev.workItems, itemId],
    }));
  }, []);

  const selectAllWorkItems = () => {
    setForm((prev) => ({
      ...prev,
      workItems:
        prev.workItems.length === WORK_ITEMS.length
          ? []
          : WORK_ITEMS.map((item) => item.id),
    }));
  };

  const buildUserMessage = (data: ProjectForm): string => {
    const selectedItems = WORK_ITEMS.filter((item) =>
      data.workItems.includes(item.id)
    ).map((item) => item.label);

    return `Please provide a detailed construction cost estimate for the following project:

Project Type: ${data.projectType}
Project Name: ${data.projectName || 'Unnamed Project'}
Square Footage: ${data.squareFootage} sq ft
Number of Stories: ${data.stories}
Location: ${data.city ? data.city + ', ' : ''}${data.state}${data.zipCode ? ' ' + data.zipCode : ''}
Quality Level: ${data.qualityLevel}
Work Items: ${selectedItems.join(', ')}
${data.bedrooms ? `Bedrooms: ${data.bedrooms}` : ''}
${data.bathrooms ? `Bathrooms: ${data.bathrooms}` : ''}
${data.additionalDetails ? `Additional Details: ${data.additionalDetails}` : ''}
${data.timeline ? `Desired Timeline: ${data.timeline}` : ''}`;
  };

  const generateEstimate = useCallback(async () => {
    if (!form.projectType || !form.squareFootage || !form.state || form.workItems.length === 0) {
      setError('Please fill in project type, square footage, state, and select at least one work item.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setEstimate(null);

    try {
      const userMessage = buildUserMessage(form);

      // Use relay server if configured, otherwise call OpenAI directly
      if (LOCAL_RELAY_SERVER_URL) {
        const relayBase = LOCAL_RELAY_SERVER_URL.replace(/^ws/, 'http').replace(/\/$/, '');
        const response = await fetch(`${relayBase}/api/estimate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(form),
        });
        if (!response.ok) {
          const err = await response.json();
          throw new Error(err.error || `Server error ${response.status}`);
        }
        const data = await response.json();
        setEstimate(data);
      } else if (OPENAI_API_KEY) {
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${OPENAI_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: 'gpt-4o',
            messages: [
              { role: 'system', content: ESTIMATOR_SYSTEM_PROMPT },
              { role: 'user', content: userMessage },
            ],
            response_format: { type: 'json_object' },
            temperature: 0.3,
          }),
        });
        if (!response.ok) {
          const err = await response.json();
          throw new Error(err.error?.message || `API error ${response.status}`);
        }
        const result = await response.json();
        const data = JSON.parse(result.choices[0].message.content);
        setEstimate(data);
      } else {
        throw new Error(
          'No API configuration found. Set REACT_APP_OPENAI_API_KEY in your .env file, or start the relay server and set REACT_APP_LOCAL_RELAY_SERVER_URL.'
        );
      }
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred');
    } finally {
      setIsLoading(false);
    }
  }, [form]);

  const confidenceColor = (level: string) => {
    if (level === 'High') return '#4CAF50';
    if (level === 'Medium') return '#FF9800';
    return '#f44336';
  };

  const toggleSection = (section: string) => {
    setExpandedSection((prev) => (prev === section ? null : section));
  };

  return (
    <div data-component="ConstructionEstimatorPage">
      {/* Header */}
      <div className="estimator-header">
        <div className="header-content">
          <div className="header-icon">
            <Home size={28} />
          </div>
          <div>
            <h1>AI Construction Estimator</h1>
            <p>Get instant, AI-powered cost estimates for your construction project</p>
          </div>
        </div>
      </div>

      <div className="estimator-body">
        {/* LEFT: Form */}
        <div className="estimator-form">
          {/* Project Info */}
          <div className="form-section">
            <div className="section-title">
              <Layers size={16} />
              <span>Project Information</span>
            </div>

            <div className="form-row">
              <div className="form-field">
                <label>Project Name (optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Smith Residence"
                  value={form.projectName}
                  onChange={(e) => setForm((p) => ({ ...p, projectName: e.target.value }))}
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-field">
                <label>Project Type *</label>
                <select
                  value={form.projectType}
                  onChange={(e) => setForm((p) => ({ ...p, projectType: e.target.value }))}
                >
                  <option value="">Select project type...</option>
                  {PROJECT_TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-row two-col">
              <div className="form-field">
                <label>Square Footage *</label>
                <input
                  type="number"
                  placeholder="e.g. 2500"
                  min="100"
                  value={form.squareFootage}
                  onChange={(e) => setForm((p) => ({ ...p, squareFootage: e.target.value }))}
                />
              </div>
              <div className="form-field">
                <label>Number of Stories</label>
                <select
                  value={form.stories}
                  onChange={(e) => setForm((p) => ({ ...p, stories: e.target.value }))}
                >
                  <option value="1">1 Story</option>
                  <option value="2">2 Stories</option>
                  <option value="3">3+ Stories</option>
                </select>
              </div>
            </div>
          </div>

          {/* Location */}
          <div className="form-section">
            <div className="section-title">
              <MapPin size={16} />
              <span>Location</span>
            </div>

            <div className="form-row two-col">
              <div className="form-field">
                <label>State *</label>
                <select
                  value={form.state}
                  onChange={(e) => setForm((p) => ({ ...p, state: e.target.value }))}
                >
                  <option value="">Select state...</option>
                  {US_STATES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label>City (optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Austin"
                  value={form.city}
                  onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-field half-width">
                <label>ZIP Code (optional)</label>
                <input
                  type="text"
                  placeholder="e.g. 78701"
                  maxLength={5}
                  value={form.zipCode}
                  onChange={(e) => setForm((p) => ({ ...p, zipCode: e.target.value }))}
                />
              </div>
            </div>
          </div>

          {/* Quality Level */}
          <div className="form-section">
            <div className="section-title">
              <Star size={16} />
              <span>Quality Level</span>
            </div>
            <div className="quality-grid">
              {QUALITY_LEVELS.map((level) => (
                <div
                  key={level.id}
                  className={`quality-card ${form.qualityLevel === level.id ? 'selected' : ''}`}
                  style={{ '--accent-color': level.color } as React.CSSProperties}
                  onClick={() => setForm((p) => ({ ...p, qualityLevel: level.id }))}
                >
                  <div className="quality-stars">
                    {Array.from({ length: level.stars }).map((_, i) => (
                      <span key={i} className="star">★</span>
                    ))}
                    {Array.from({ length: 4 - level.stars }).map((_, i) => (
                      <span key={i} className="star empty">★</span>
                    ))}
                  </div>
                  <div className="quality-label">{level.label}</div>
                  <div className="quality-desc">{level.description}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Work Items */}
          <div className="form-section">
            <div className="section-title">
              <CheckSquare size={16} />
              <span>Work Items *</span>
              <button className="select-all-btn" onClick={selectAllWorkItems}>
                {form.workItems.length === WORK_ITEMS.length ? 'Deselect All' : 'Select All'}
              </button>
            </div>
            <div className="work-items-grid">
              {WORK_ITEMS.map((item) => (
                <div
                  key={item.id}
                  className={`work-item ${form.workItems.includes(item.id) ? 'selected' : ''}`}
                  onClick={() => toggleWorkItem(item.id)}
                >
                  <span className="work-item-icon">{item.icon}</span>
                  <span className="work-item-label">{item.label}</span>
                  <span className="work-item-check">
                    {form.workItems.includes(item.id) ? '✓' : ''}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Additional Details */}
          <div className="form-section">
            <div className="section-title">
              <Info size={16} />
              <span>Additional Details</span>
            </div>

            <div className="form-row two-col">
              <div className="form-field">
                <label>Bedrooms</label>
                <select
                  value={form.bedrooms}
                  onChange={(e) => setForm((p) => ({ ...p, bedrooms: e.target.value }))}
                >
                  <option value="">N/A</option>
                  {['1', '2', '3', '4', '5', '6+'].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label>Bathrooms</label>
                <select
                  value={form.bathrooms}
                  onChange={(e) => setForm((p) => ({ ...p, bathrooms: e.target.value }))}
                >
                  <option value="">N/A</option>
                  {['1', '1.5', '2', '2.5', '3', '3.5', '4+'].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-row two-col">
              <div className="form-field">
                <label>Desired Timeline</label>
                <select
                  value={form.timeline}
                  onChange={(e) => setForm((p) => ({ ...p, timeline: e.target.value }))}
                >
                  <option value="">No preference</option>
                  <option value="ASAP">ASAP / Rush</option>
                  <option value="3-6 months">3–6 months</option>
                  <option value="6-12 months">6–12 months</option>
                  <option value="12-18 months">12–18 months</option>
                  <option value="18+ months">18+ months</option>
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="form-field">
                <label>Special Features / Notes</label>
                <textarea
                  placeholder="e.g. Sloped lot, custom millwork, solar panels, pool, smart home systems..."
                  rows={3}
                  value={form.additionalDetails}
                  onChange={(e) => setForm((p) => ({ ...p, additionalDetails: e.target.value }))}
                />
              </div>
            </div>
          </div>

          {/* Generate Button */}
          {error && (
            <div className="error-banner">
              <AlertTriangle size={16} />
              <span>{error}</span>
            </div>
          )}

          <button
            className={`generate-btn ${isLoading ? 'loading' : ''}`}
            onClick={generateEstimate}
            disabled={isLoading}
          >
            {isLoading ? (
              <>
                <span className="spinner" />
                Generating AI Estimate...
              </>
            ) : (
              <>
                <Zap size={18} />
                Generate AI Estimate
              </>
            )}
          </button>
        </div>

        {/* RIGHT: Results */}
        <div className="estimator-results">
          {!estimate && !isLoading && (
            <div className="results-placeholder">
              <div className="placeholder-icon">
                <DollarSign size={48} />
              </div>
              <h3>Your estimate will appear here</h3>
              <p>Fill in your project details and click "Generate AI Estimate" to get a detailed cost breakdown powered by AI.</p>
              <ul>
                <li>✓ Detailed cost by category</li>
                <li>✓ Regional pricing adjustments</li>
                <li>✓ Timeline estimates</li>
                <li>✓ Expert recommendations</li>
              </ul>
            </div>
          )}

          {isLoading && (
            <div className="results-loading">
              <div className="loading-animation">
                <div className="pulse-ring" />
                <Zap size={32} />
              </div>
              <h3>Analyzing your project...</h3>
              <p>Our AI is calculating costs based on current market rates, your location, and project specifications.</p>
            </div>
          )}

          {estimate && !isLoading && (
            <div className="results-content">
              {/* Total Cost Hero */}
              <div className="cost-hero">
                <div className="cost-label">Estimated Total Cost</div>
                <div className="cost-range">
                  <span className="cost-min">{formatCurrency(estimate.totalMin)}</span>
                  <span className="cost-separator">–</span>
                  <span className="cost-max">{formatCurrency(estimate.totalMax)}</span>
                </div>
                <div className="cost-meta">
                  <span>
                    <DollarSign size={14} />
                    {formatCurrency(estimate.pricePerSqftMin)}–{formatCurrency(estimate.pricePerSqftMax)} / sq ft
                  </span>
                  <span>
                    <Clock size={14} />
                    {estimate.timeline.minMonths}–{estimate.timeline.maxMonths} months
                  </span>
                  <span
                    className="confidence-badge"
                    style={{ background: confidenceColor(estimate.confidenceLevel) }}
                  >
                    {estimate.confidenceLevel} Confidence
                  </span>
                </div>
              </div>

              {/* Timeline */}
              {estimate.timeline.description && (
                <div className="timeline-note">
                  <Clock size={14} />
                  <span>{estimate.timeline.description}</span>
                </div>
              )}

              {/* Category Breakdown */}
              <div className="results-section">
                <h3>Cost Breakdown by Category</h3>
                <div className="categories-list">
                  {estimate.categories.map((cat, i) => (
                    <div key={i} className="category-item">
                      <div className="category-header">
                        <span className="category-name">{cat.name}</span>
                        <span className="category-cost">
                          {formatCurrency(cat.min)} – {formatCurrency(cat.max)}
                        </span>
                      </div>
                      <div className="category-bar-row">
                        <div className="category-bar">
                          <div
                            className="category-bar-fill"
                            style={{ width: `${Math.min(cat.percentage, 100)}%` }}
                          />
                        </div>
                        <span className="category-pct">{cat.percentage}%</span>
                      </div>
                      {cat.description && (
                        <div className="category-desc">{cat.description}</div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Collapsible sections */}
              {estimate.recommendations && estimate.recommendations.length > 0 && (
                <div className="collapsible-section">
                  <button
                    className="collapsible-toggle"
                    onClick={() => toggleSection('recommendations')}
                  >
                    <div className="toggle-left">
                      <ThumbsUp size={16} />
                      <span>Recommendations ({estimate.recommendations.length})</span>
                    </div>
                    {expandedSection === 'recommendations' ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>
                  {expandedSection === 'recommendations' && (
                    <ul className="collapsible-list recommendations">
                      {estimate.recommendations.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {estimate.assumptions && estimate.assumptions.length > 0 && (
                <div className="collapsible-section">
                  <button
                    className="collapsible-toggle"
                    onClick={() => toggleSection('assumptions')}
                  >
                    <div className="toggle-left">
                      <Info size={16} />
                      <span>Assumptions ({estimate.assumptions.length})</span>
                    </div>
                    {expandedSection === 'assumptions' ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>
                  {expandedSection === 'assumptions' && (
                    <ul className="collapsible-list assumptions">
                      {estimate.assumptions.map((a, i) => (
                        <li key={i}>{a}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {estimate.riskFactors && estimate.riskFactors.length > 0 && (
                <div className="collapsible-section">
                  <button
                    className="collapsible-toggle"
                    onClick={() => toggleSection('risks')}
                  >
                    <div className="toggle-left">
                      <AlertTriangle size={16} />
                      <span>Risk Factors ({estimate.riskFactors.length})</span>
                    </div>
                    {expandedSection === 'risks' ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>
                  {expandedSection === 'risks' && (
                    <ul className="collapsible-list risks">
                      {estimate.riskFactors.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {estimate.notes && (
                <div className="estimate-notes">
                  <Info size={14} />
                  <span>{estimate.notes}</span>
                </div>
              )}

              <div className="disclaimer">
                This estimate is generated by AI based on typical market rates and the information provided. Actual costs may vary. Always obtain multiple bids from licensed contractors.
              </div>

              <button
                className="new-estimate-btn"
                onClick={() => {
                  setEstimate(null);
                  setError(null);
                }}
              >
                Generate New Estimate
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
