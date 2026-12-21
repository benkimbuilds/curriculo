"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { SkillRadar } from "@/components/skills/skill-radar";
import type {
  AccountStatusPoint,
  EvaluationOverview,
  RoleDistributionPoint,
  SignupsTrendPoint,
} from "@/modules/admin/summary-metrics";

type AdminSummaryChartsProps = {
  signupsTrend: SignupsTrendPoint[];
  accountStatus: AccountStatusPoint[];
  roleDistribution: RoleDistributionPoint[];
  evaluationOverview: EvaluationOverview;
};

const tooltipStyle = {
  background: "#fffdf7",
  border: "1px solid #ded8ca",
  borderRadius: 10,
  color: "#0f3028",
  fontSize: 12,
};

function ChartEmpty({ message }: { message: string }) {
  return <p className="admin-summary__chart-empty">{message}</p>;
}

export function AdminSummaryCharts({
  signupsTrend,
  accountStatus,
  roleDistribution,
  evaluationOverview,
}: AdminSummaryChartsProps) {
  const hasSignups = signupsTrend.some((point) => point.value > 0);
  const hasStatus = accountStatus.some((point) => point.value > 0);
  const hasRoles = roleDistribution.some((point) => point.value > 0);
  const statusTotal = accountStatus.reduce((sum, point) => sum + point.value, 0);

  return (
    <div className="admin-summary__panels">
      <section className="panel admin-summary__tabs-panel">
        <div className="admin-summary__charts">
          <section aria-label="Panorama general de evaluaciones" className="admin-summary__chart">
        <div className="panel__header">
          <div>
            <p className="eyebrow">Currículo adaptativo</p>
            <h2>Panorama general</h2>
          </div>
          <small>
            {evaluationOverview.evaluatedCount} evaluados ·{" "}
            {Math.max(0, evaluationOverview.totalAccounts - evaluationOverview.evaluatedCount)} sin evaluar
          </small>
        </div>
        {evaluationOverview.average ? (
          <div className="admin-summary__evaluation">
            <div className="admin-summary__evaluation-grid">
              <SkillRadar baseline={evaluationOverview.average} className="admin-summary__radar" />
              <div className="admin-summary__evaluation-side">
                <div className="admin-summary__levels">
                  <h3>Nivel de cada persona evaluada</h3>
                  <p className="admin-summary__levels-note">
                    Se ubica según su promedio general (0 a 100). Total: {evaluationOverview.evaluatedCount}{" "}
                    {evaluationOverview.evaluatedCount === 1 ? "persona" : "personas"}.
                  </p>
                  <ul>
                    {evaluationOverview.levelDistribution.map((level) => {
                      const pct =
                        evaluationOverview.evaluatedCount > 0
                          ? Math.round((level.value / evaluationOverview.evaluatedCount) * 100)
                          : 0;
                      return (
                        <li key={level.id}>
                          <div className="admin-summary__level-row">
                            <span>
                              {level.label}
                              <small> · puntaje {level.range}</small>
                            </span>
                            <strong>
                              {level.value} {level.value === 1 ? "persona" : "personas"}
                              <small> · {pct}%</small>
                            </strong>
                          </div>
                          <div aria-hidden="true" className="admin-summary__level-bar">
                            <span style={{ backgroundColor: level.color, width: `${pct}%` }} />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                <div className="admin-summary__skill-highlights">
                  <div>
                    <h3>Más fuertes</h3>
                    <ul>
                      {evaluationOverview.topSkills.map((skill) => (
                        <li key={skill.id}>
                          <span>{skill.label}</span>
                          <strong>{skill.score}</strong>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3>Por reforzar</h3>
                    <ul>
                      {evaluationOverview.focusSkills.map((skill) => (
                        <li key={skill.id}>
                          <span>{skill.label}</span>
                          <strong>{skill.score}</strong>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <ChartEmpty message="Aún no hay evaluaciones completadas." />
        )}
      </section>

      <section aria-label="Registros por semana y estado de cuentas" className="admin-summary__chart">
        <div className="panel__header">
          <div>
            <p className="eyebrow">Nuevos usuarios</p>
            <h2>Registros por semana</h2>
          </div>
          <small>Últimas 6 semanas</small>
        </div>
        <div className="admin-summary__chart-canvas admin-summary__chart-canvas--trend">
          {hasStatus ? (
            <div aria-label="Estado actual de cuentas" className="admin-summary__status-overlay">
              <div className="admin-summary__status-donut">
                <PieChart height={92} width={92}>
                  <Pie
                    cx="50%"
                    cy="50%"
                    data={accountStatus}
                    dataKey="value"
                    innerRadius={28}
                    nameKey="label"
                    outerRadius={42}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {accountStatus.map((entry) => (
                      <Cell fill={entry.color} key={entry.key} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value, name) => [Number(value ?? 0), String(name)]}
                  />
                </PieChart>
                <span className="admin-summary__status-donut-total">
                  <strong>{statusTotal}</strong>
                  <small>cuentas</small>
                </span>
              </div>
              <div className="admin-summary__status-info">
                <span className="admin-summary__status-title">Estado actual</span>
                <ul className="admin-summary__status-overlay-list">
                  {accountStatus.map((entry) => (
                    <li key={entry.key}>
                      <span
                        aria-hidden="true"
                        className="admin-summary__status-dot"
                        style={{ backgroundColor: entry.color }}
                      />
                      <span>{entry.label}</span>
                      <strong>{entry.value}</strong>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}
          {hasSignups ? (
            <ResponsiveContainer height={300} width="100%">
              <AreaChart data={signupsTrend} margin={{ top: 16, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="signupsFill" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#173f35" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#173f35" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#ded8ca" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "#68746f", fontSize: 11 }} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: "#68746f", fontSize: 11 }} tickLine={false} width={36} />
                <Tooltip contentStyle={tooltipStyle} formatter={(value) => [Number(value ?? 0), "Registros"]} />
                <Area
                  dataKey="value"
                  fill="url(#signupsFill)"
                  name="Registros"
                  stroke="#173f35"
                  strokeWidth={2}
                  type="monotone"
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <ChartEmpty message="Aún no hay registros en las últimas 6 semanas." />
          )}
        </div>
      </section>
        </div>
      </section>

      <section aria-label="Distribución de roles" className="panel admin-summary__tabs-panel">
        <div className="admin-summary__chart">
          <div className="panel__header">
            <div>
              <p className="eyebrow">Acceso</p>
              <h2>Roles asignados</h2>
            </div>
            <small>Por organización</small>
          </div>
          {hasRoles ? (
            <div className="admin-summary__chart-canvas">
              <ResponsiveContainer height={240} width="100%">
                <BarChart
                  data={roleDistribution}
                  layout="vertical"
                  margin={{ top: 8, right: 16, left: 8, bottom: 0 }}
                >
                  <CartesianGrid horizontal={false} stroke="#ded8ca" strokeDasharray="3 3" />
                  <XAxis allowDecimals={false} tick={{ fill: "#68746f", fontSize: 11 }} type="number" />
                  <YAxis
                    dataKey="label"
                    tick={{ fill: "#0f3028", fontSize: 11 }}
                    tickLine={false}
                    type="category"
                    width={120}
                  />
                  <Tooltip contentStyle={tooltipStyle} formatter={(value) => [Number(value ?? 0), "Asignaciones"]} />
                  <Bar dataKey="value" fill="#78aeda" name="Asignaciones" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <ChartEmpty message="Todavía no hay roles asignados en la organización." />
          )}
        </div>
      </section>
    </div>
  );
}
