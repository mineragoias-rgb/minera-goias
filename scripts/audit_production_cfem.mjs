#!/usr/bin/env node
// Read-only audit of the local AMB/CFEM source files and prepared production extract.
// Source workbooks/CSVs are intentionally not copied or modified by this script.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = (...parts) => path.join(root, ...parts);
const hash = (buffer) => createHash('sha256').update(buffer).digest('hex').toUpperCase();

function parseDelimited(text, delimiter) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field.replace(/\r$/, '')); rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (field.length || row.length) { row.push(field.replace(/\r$/, '')); rows.push(row); }
  return rows.filter((r) => r.some((v) => v !== ''));
}

async function readSource(relativePath, delimiter) {
  const bytes = await readFile(source(relativePath));
  return { sha256: hash(bytes), rows: parseDelimited(new TextDecoder('windows-1252').decode(bytes), delimiter) };
}

const n = (s) => s == null || s.trim() === '' ? null : Number(s.trim().replace(',', '.'));
const add = (obj, key, value) => { obj[key] = (obj[key] ?? 0) + value; };

const cfemFile = 'Squad 1/Dados brutos/ANM - CFEM/CFEM_Arrecadacao_2022_2026_GO.csv';
const cfemSource = await readSource(cfemFile, ';');
const cfemRows = cfemSource.rows.slice(1);
const exact = new Map();
const cfemByYear = {};
let missingQuantity = 0, missingValue = 0;
for (const row of cfemRows) {
  const [year, month, process, processYear, personType, taxId, substance, uf, municipalityCode,
    municipality, quantity, unitRaw, value] = row;
  const unit = (unitRaw ?? '').trim();
  const yearStats = cfemByYear[year] ??= { rows: 0, uniqueRows: 0, duplicateGroups: 0, duplicateExtraRows: 0,
    grossBrl: 0, duplicateExtraBrl: 0, units: {}, duplicateExtraQuantityByUnit: {} };
  yearStats.rows++;
  add(yearStats.units, unit, 1);
  const amount = n(value);
  if (amount == null) missingValue++;
  else yearStats.grossBrl += amount;
  if (n(quantity) == null) missingQuantity++;
  const key = JSON.stringify(row);
  const group = exact.get(key) ?? { count: 0, row };
  group.count++;
  exact.set(key, group);
}
for (const { count, row } of exact.values()) {
  const y = cfemByYear[row[0]];
  y.uniqueRows++;
  if (count > 1) {
    y.duplicateGroups++;
    y.duplicateExtraRows += count - 1;
    const amount = n(row[12]) ?? 0;
    const quantity = n(row[10]) ?? 0;
    y.duplicateExtraBrl += amount * (count - 1);
    add(y.duplicateExtraQuantityByUnit, (row[11] ?? '').trim(), quantity * (count - 1));
  }
}

const atlas = JSON.parse(await readFile(source('data/atlas/atlas.json'), 'utf8'));
const atlasCfem = Object.fromEntries(atlas.cfem_years.map((r) => [String(r.Ano), r]));
for (const [year, stats] of Object.entries(cfemByYear)) {
  stats.grossBrl = Number(stats.grossBrl.toFixed(2));
  stats.duplicateExtraBrl = Number(stats.duplicateExtraBrl.toFixed(2));
  stats.matchesAtlasSourceSum = Math.abs(stats.grossBrl - atlasCfem[year].valor) <= 0.01;
}
const totalCfemRows = cfemRows.length;
const totalUniqueCfemRows = [...exact.values()].length;
const totalDuplicateGroups = Object.values(cfemByYear).reduce((s, x) => s + x.duplicateGroups, 0);
const totalDuplicateExtraRows = totalCfemRows - totalUniqueCfemRows;
const totalDuplicateExtraBrl = Number(Object.values(cfemByYear).reduce((s, x) => s + x.duplicateExtraBrl, 0).toFixed(2));

const beneficiatedFile = 'Squad 1/Dados brutos/ANM - Anuário Mineral Brasileiro (AMB)/Producao_Beneficiada.csv';
const beneficiatedSource = await readSource(beneficiatedFile, ',');
const beneficiatedRows = beneficiatedSource.rows.slice(1).filter((r) => r[1] === 'GO');
const beneficiated = {};
const quantityKeys = new Map();
for (const row of beneficiatedRows) {
  const [year, , , mineral, quantity, unit] = row;
  const stats = beneficiated[year] ??= { rows: 0, missingProductionQuantity: 0, units: {} };
  stats.rows++;
  if (!quantity) stats.missingProductionQuantity++;
  add(stats.units, unit, 1);
  const key = `${year}\t${quantity}\t${unit}`;
  const group = quantityKeys.get(key) ?? [];
  group.push(mineral);
  quantityKeys.set(key, group);
}
const repeatedBeneficiated = [...quantityKeys.entries()]
  .filter(([, minerals]) => minerals.length > 1)
  .map(([key, minerals]) => ({ key, minerals }));

const romFile = 'Squad 1/Dados brutos/ANM - Anuário Mineral Brasileiro (AMB)/Producao_Bruta.csv';
const romSource = await readSource(romFile, ',');
const romRows = romSource.rows.slice(1).filter((r) => r[1] === 'GO');
const romByYear = {};
const romQuantityGroups = new Map();
for (const row of romRows) {
  const [year, , , mineral, quantity] = row;
  const stats = romByYear[year] ??= { rows: 0, missingProductionQuantity: 0, totalTonnesAcrossCategories: 0 };
  stats.rows++;
  const value = n(quantity);
  if (value == null) stats.missingProductionQuantity++;
  else stats.totalTonnesAcrossCategories += value;
  if (value > 0) {
    const key = `${year}\t${quantity}`;
    const group = romQuantityGroups.get(key) ?? [];
    group.push(mineral);
    romQuantityGroups.set(key, group);
  }
}
for (const stats of Object.values(romByYear)) stats.totalTonnesAcrossCategories = Number(stats.totalTonnesAcrossCategories.toFixed(6));
const repeatedRomQuantities = [...romQuantityGroups.entries()]
  .filter(([, minerals]) => minerals.length > 1)
  .map(([key, minerals]) => ({ key, minerals }));
const rom2025 = romRows.filter((r) => r[0] === '2025')
  .map((r) => ({ mineral: r[3], tonnes: n(r[4]) ?? 0 }))
  .filter((r) => r.tonnes > 0)
  .sort((a, b) => b.tonnes - a.tonnes)
  .slice(0, 12);
const atlasRom = atlas.charts.rom_minerals;

const preparedPath = 'data/production/beneficiated_go_2010_2025.csv';
const preparedBytes = await readFile(source(preparedPath));
const preparedRows = parseDelimited(new TextDecoder('utf-8').decode(preparedBytes), ',');
const preparedKeys = new Set(preparedRows.slice(1).map((r) => `${r[0]}\t${r[3]}`));

console.log(JSON.stringify({
  inputHashes: {
    cfemCsvSha256: cfemSource.sha256,
    beneficiatedAmbCsvSha256: beneficiatedSource.sha256,
    runOfMineAmbCsvSha256: romSource.sha256,
    preparedBeneficiatedCsvSha256: hash(preparedBytes),
  },
  cfem: {
    rows: totalCfemRows,
    uniqueWholeRows: totalUniqueCfemRows,
    exactDuplicateGroups: totalDuplicateGroups,
    exactDuplicateExtraRows: totalDuplicateExtraRows,
    exactDuplicateExtraSharePct: Number((100 * totalDuplicateExtraRows / totalCfemRows).toFixed(2)),
    missingQuantityRows: missingQuantity,
    missingValueRows: missingValue,
    duplicateExtraBrl: totalDuplicateExtraBrl,
    candidateDedupTotalBrl: Number((atlas.cfem_years.reduce((s, r) => s + r.valor, 0) - totalDuplicateExtraBrl).toFixed(2)),
    byYear: cfemByYear,
  },
  beneficiatedProduction: {
    coverageYears: Object.keys(beneficiated),
    rows: beneficiatedRows.length,
    byYear: beneficiated,
    exactRepeatedQuantityUnitGroups: repeatedBeneficiated,
  },
  runOfMineProduction: {
    coverageYears: Object.keys(romByYear),
    rows: romRows.length,
    byYear: romByYear,
    repeatedPositiveTonnesAcrossMinerals: repeatedRomQuantities,
    dashboard2025Top12MatchesSource: rom2025.every((r, i) =>
      atlasRom.labels[i] === r.mineral && Math.abs(atlasRom.values[0][i] - r.tonnes / 1_000_000) < 0.0001),
    source2025Top12: rom2025,
  },
  preparedExtract: {
    dataRows: preparedRows.length - 1,
    uniqueYearMineralKeys: preparedKeys.size,
    years: [...new Set(preparedRows.slice(1).map((r) => r[0]))],
  },
}, null, 2));
