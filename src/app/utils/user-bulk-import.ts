import { PortalUser, Role, ROLES, roleLabel } from '../models/dialysis.models';

export interface BulkUserPreviewRow {
  rowNumber: number;
  name: string;
  employeeId: string;
  id: string;
  email: string;
  mobile: string;
  department: string;
  roleRaw: string;
  role: Role | null;
  shift: string;
  status: 'Active' | 'Inactive';
  errors: string[];
  valid: boolean;
}

const TEMPLATE_HEADERS = [
  { key: 'name', label: 'Full Name *', mandatory: true, width: 170, desc: 'Staff full name as per hospital records' },
  { key: 'employeeId', label: 'Employee ID *', mandatory: true, width: 120, desc: 'Mandatory unique hospital employee ID (e.g. EMP-1045)' },
  { key: 'id', label: 'User ID *', mandatory: true, width: 115, desc: 'Unique login User ID (e.g. NUR-014)' },
  { key: 'email', label: 'Email Address *', mandatory: true, width: 210, desc: 'Valid unique work email address' },
  { key: 'mobile', label: 'Mobile Number *', mandatory: true, width: 125, desc: '10-digit mobile number (digits only)' },
  { key: 'department', label: 'Department *', mandatory: true, width: 150, desc: 'e.g. Renal Care Unit, Nephrology, OPD' },
  { key: 'role', label: 'Role *', mandatory: true, width: 115, desc: 'OPD, Nurse, Doctor, Technician, Admin, Quality, or Patient' },
  { key: 'shift', label: 'Shift', mandatory: false, width: 115, desc: 'Optional (e.g. Morning, Afternoon, Evening)' },
  { key: 'status', label: 'Account Status', mandatory: false, width: 115, desc: 'Optional: Active or Inactive (default: Active)' },
] as const;

const SAMPLE_ROWS = [
  ['Dr. Priya Nair', 'EMP-2041', 'DOC-041', 'priya.nair@tsrmmchrc.edu', '9840123456', 'Nephrology', 'Doctor', 'Morning', 'Active'],
  ['S. Karthik', 'EMP-3088', 'TEC-088', 'karthik.s@tsrmmchrc.edu', '9840987654', 'Renal Care Unit', 'Technician', 'Afternoon', 'Active'],
];

function xmlEscape(val: string): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function triggerDownload(content: string, filename: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Downloads a uniquely styled SpreadsheetML Excel workbook (.xls) with 2 sheets. */
export function downloadUserBulkExcelTemplate(): void {
  const colDefs = TEMPLATE_HEADERS.map(h => `<Column ss:AutoFitWidth="0" ss:Width="${h.width}"/>`).join('');

  const headerCells = TEMPLATE_HEADERS.map(
    h => `<Cell ss:StyleID="${h.mandatory ? 'MandatoryHeader' : 'OptionalHeader'}"><Data ss:Type="String">${xmlEscape(h.label)}</Data></Cell>`
  ).join('');

  const sampleRowXml = SAMPLE_ROWS.map(
    (row, idx) =>
      `<Row ss:Height="22">${row
        .map(cell => `<Cell ss:StyleID="${idx % 2 === 0 ? 'SampleEven' : 'SampleOdd'}"><Data ss:Type="String">${xmlEscape(cell)}</Data></Cell>`)
        .join('')}</Row>`
  ).join('');

  const blankRowsXml = Array.from({ length: 20 }, (_, rIdx) => {
    const style = rIdx % 2 === 0 ? 'DataEven' : 'DataOdd';
    return `<Row ss:Height="22">${TEMPLATE_HEADERS.map(() => `<Cell ss:StyleID="${style}"><Data ss:Type="String"></Data></Cell>`).join('')}</Row>`;
  }).join('');

  const instructionRowsXml = TEMPLATE_HEADERS.map(
    (h, idx) =>
      `<Row ss:Height="22">
        <Cell ss:StyleID="${idx % 2 === 0 ? 'DataEven' : 'DataOdd'}"><Data ss:Type="String">${xmlEscape(h.label)}</Data></Cell>
        <Cell ss:StyleID="${h.mandatory ? 'ReqBadge' : 'OptBadge'}"><Data ss:Type="String">${h.mandatory ? 'Mandatory' : 'Optional'}</Data></Cell>
        <Cell ss:StyleID="${idx % 2 === 0 ? 'DataEven' : 'DataOdd'}"><Data ss:Type="String">${xmlEscape(h.desc)}</Data></Cell>
      </Row>`
  ).join('');

  const roleRowsXml = ROLES.map(
    (r, idx) =>
      `<Row ss:Height="20">
        <Cell ss:StyleID="${idx % 2 === 0 ? 'DataEven' : 'DataOdd'}"><Data ss:Type="String">${xmlEscape(r)}</Data></Cell>
        <Cell ss:StyleID="${idx % 2 === 0 ? 'DataEven' : 'DataOdd'}"><Data ss:Type="String">${xmlEscape(roleLabel(r))}</Data></Cell>
        <Cell ss:StyleID="${idx % 2 === 0 ? 'DataEven' : 'DataOdd'}"><Data ss:Type="String">Portal access role</Data></Cell>
      </Row>`
  ).join('');

  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:o="urn:schemas-microsoft-com:office:office"
  xmlns:x="urn:schemas-microsoft-com:office:excel"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="Default" ss:Name="Normal">
      <Font ss:FontName="Segoe UI" ss:Size="10" ss:Color="#1E293B"/>
      <Alignment ss:Vertical="Center"/>
    </Style>
    <Style ss:ID="TitleBanner">
      <Font ss:FontName="Segoe UI" ss:Size="14" ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#6B1D2F" ss:Pattern="Solid"/>
      <Alignment ss:Horizontal="Left" ss:Vertical="Center" ss:Indent="1"/>
    </Style>
    <Style ss:ID="SubBanner">
      <Font ss:FontName="Segoe UI" ss:Size="9" ss:Italic="1" ss:Color="#6B1D2F"/>
      <Interior ss:Color="#FAF0F3" ss:Pattern="Solid"/>
      <Alignment ss:Horizontal="Left" ss:Vertical="Center" ss:Indent="1"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#DFC6CF"/>
      </Borders>
    </Style>
    <Style ss:ID="MandatoryHeader">
      <Font ss:FontName="Segoe UI" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#7A2237" ss:Pattern="Solid"/>
      <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
      <Borders>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#561626"/>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#4A1220"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#9B4157"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#9B4157"/>
      </Borders>
    </Style>
    <Style ss:ID="OptionalHeader">
      <Font ss:FontName="Segoe UI" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#475569" ss:Pattern="Solid"/>
      <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
      <Borders>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#334155"/>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#1E293B"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#64748B"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#64748B"/>
      </Borders>
    </Style>
    <Style ss:ID="SampleEven">
      <Font ss:FontName="Segoe UI" ss:Size="10" ss:Italic="1" ss:Color="#475569"/>
      <Interior ss:Color="#FDF7F9" ss:Pattern="Solid"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E6D5DC"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#EFE4E8"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#EFE4E8"/>
      </Borders>
    </Style>
    <Style ss:ID="SampleOdd">
      <Font ss:FontName="Segoe UI" ss:Size="10" ss:Italic="1" ss:Color="#475569"/>
      <Interior ss:Color="#F7EEF1" ss:Pattern="Solid"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E6D5DC"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#EFE4E8"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#EFE4E8"/>
      </Borders>
    </Style>
    <Style ss:ID="DataEven">
      <Font ss:FontName="Segoe UI" ss:Size="10" ss:Color="#0F172A"/>
      <Interior ss:Color="#FFFFFF" ss:Pattern="Solid"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
    </Style>
    <Style ss:ID="DataOdd">
      <Font ss:FontName="Segoe UI" ss:Size="10" ss:Color="#0F172A"/>
      <Interior ss:Color="#F8FAFC" ss:Pattern="Solid"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
    </Style>
    <Style ss:ID="ReqBadge">
      <Font ss:FontName="Segoe UI" ss:Size="9" ss:Bold="1" ss:Color="#991B1B"/>
      <Interior ss:Color="#FEE2E2" ss:Pattern="Solid"/>
      <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#FECACA"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#FECACA"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#FECACA"/>
      </Borders>
    </Style>
    <Style ss:ID="OptBadge">
      <Font ss:FontName="Segoe UI" ss:Size="9" ss:Bold="1" ss:Color="#334155"/>
      <Interior ss:Color="#E2E8F0" ss:Pattern="Solid"/>
      <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
      </Borders>
    </Style>
  </Styles>
  <Worksheet ss:Name="User Upload Template">
    <Table>
      ${colDefs}
      <Row ss:Height="34">
        <Cell ss:MergeAcross="${TEMPLATE_HEADERS.length - 1}" ss:StyleID="TitleBanner">
          <Data ss:Type="String">TSRMMCHRC Dialysis Safety Chain — Bulk User Creation Template</Data>
        </Cell>
      </Row>
      <Row ss:Height="22">
        <Cell ss:MergeAcross="${TEMPLATE_HEADERS.length - 1}" ss:StyleID="SubBanner">
          <Data ss:Type="String">Fields marked * are mandatory (Employee ID * is required &amp; unique). Replace or delete the 2 italic sample rows before uploading.</Data>
        </Cell>
      </Row>
      <Row ss:Height="28">${headerCells}</Row>
      ${sampleRowXml}
      ${blankRowsXml}
    </Table>
  </Worksheet>
  <Worksheet ss:Name="Instructions &amp; Roles">
    <Table>
      <Column ss:AutoFitWidth="0" ss:Width="150"/>
      <Column ss:AutoFitWidth="0" ss:Width="105"/>
      <Column ss:AutoFitWidth="0" ss:Width="360"/>
      <Row ss:Height="30">
        <Cell ss:MergeAcross="2" ss:StyleID="TitleBanner">
          <Data ss:Type="String">Field Guide &amp; Allowed Role Values</Data>
        </Cell>
      </Row>
      <Row ss:Height="24">
        <Cell ss:StyleID="MandatoryHeader"><Data ss:Type="String">Column Name</Data></Cell>
        <Cell ss:StyleID="MandatoryHeader"><Data ss:Type="String">Required</Data></Cell>
        <Cell ss:StyleID="MandatoryHeader"><Data ss:Type="String">Format &amp; Notes</Data></Cell>
      </Row>
      ${instructionRowsXml}
      <Row ss:Height="16"/>
      <Row ss:Height="24">
        <Cell ss:StyleID="OptionalHeader"><Data ss:Type="String">Role Code</Data></Cell>
        <Cell ss:StyleID="OptionalHeader"><Data ss:Type="String">Display Name</Data></Cell>
        <Cell ss:StyleID="OptionalHeader"><Data ss:Type="String">Description</Data></Cell>
      </Row>
      ${roleRowsXml}
    </Table>
  </Worksheet>
</Workbook>`;

  triggerDownload(xml, 'TSRMMCHRC_User_Bulk_Upload_Template.xls', 'application/vnd.ms-excel;charset=utf-8;');
}

export function downloadUserBulkCsvTemplate(): void {
  const header = TEMPLATE_HEADERS.map(h => `"${h.label}"`).join(',');
  const samples = SAMPLE_ROWS.map(r => r.map(c => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
  triggerDownload(`${header}\n${samples}\n`, 'TSRMMCHRC_User_Bulk_Upload_Template.csv', 'text/csv;charset=utf-8;');
}

function parseCsvLines(text: string): string[][] {
  const delimiter = text.includes('\t') && !text.includes(',') ? '\t' : ',';
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(current.trim());
      current = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i++;
      currentRow.push(current.trim());
      if (currentRow.some(c => c.length > 0)) rows.push(currentRow);
      currentRow = [];
      current = '';
    } else {
      current += ch;
    }
  }
  currentRow.push(current.trim());
  if (currentRow.some(c => c.length > 0)) rows.push(currentRow);
  return rows;
}

function parseSpreadsheetMlRows(text: string): string[][] {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const ws = doc.getElementsByTagName('Worksheet')[0];
  if (!ws) return [];
  const rowEls = Array.from(ws.getElementsByTagName('Row'));
  return rowEls
    .map(row => {
      const cells = Array.from(row.getElementsByTagName('Cell'));
      return cells.map(cell => (cell.getElementsByTagName('Data')[0]?.textContent || '').trim());
    })
    .filter(r => r.some(c => c.length > 0));
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function resolveRole(raw: string): Role | null {
  const clean = raw.trim().toLowerCase();
  if (!clean) return null;
  for (const r of ROLES) {
    if (r.toLowerCase() === clean || roleLabel(r).toLowerCase() === clean) return r;
  }
  if (clean.includes('doc')) return 'Doctor';
  if (clean.includes('nurs')) return 'Nurse';
  if (clean.includes('tech')) return 'Technician';
  if (clean.includes('opd') || clean.includes('front')) return 'OPD';
  if (clean.includes('qual')) return 'Quality';
  if (clean.includes('adm')) return 'Admin';
  if (clean.includes('pat')) return 'Patient';
  return null;
}

export async function parseUserBulkFile(file: File, existingUsers: PortalUser[]): Promise<BulkUserPreviewRow[]> {
  const text = await file.text();
  const isXml = text.trimStart().startsWith('<?xml') || text.includes('<Workbook');
  const rawRows = isXml ? parseSpreadsheetMlRows(text) : parseCsvLines(text);
  if (!rawRows.length) return [];

  // Find header row containing "name" and "employee" or "user"
  let headerIdx = rawRows.findIndex(r => {
    const joined = r.map(normalizeHeader).join('|');
    return joined.includes('fullname') || (joined.includes('name') && (joined.includes('email') || joined.includes('userid')));
  });
  if (headerIdx < 0) headerIdx = 0;

  const headers = rawRows[headerIdx].map(normalizeHeader);
  const colIndex = (matchers: string[]): number =>
    headers.findIndex(h => matchers.some(m => h === m || h.includes(m)));

  const idxName = colIndex(['fullname', 'name']);
  const idxEmpId = colIndex(['employeeid', 'empid', 'employee']);
  const idxUserId = colIndex(['userid', 'loginid', 'id']);
  const idxEmail = colIndex(['emailaddress', 'email']);
  const idxMobile = colIndex(['mobilenumber', 'mobile', 'phone']);
  const idxDept = colIndex(['department', 'dept']);
  const idxRole = colIndex(['role']);
  const idxShift = colIndex(['shift']);
  const idxStatus = colIndex(['accountstatus', 'status']);

  const existingIds = new Set(existingUsers.map(u => u.id.toLowerCase()));
  const existingEmails = new Set(existingUsers.map(u => u.email.toLowerCase()));
  const existingEmpIds = new Set(
    existingUsers.map(u => (u.employeeId || '').trim().toLowerCase()).filter(Boolean)
  );

  const seenIds = new Set<string>();
  const seenEmails = new Set<string>();
  const seenEmpIds = new Set<string>();

  const results: BulkUserPreviewRow[] = [];

  for (let i = headerIdx + 1; i < rawRows.length; i++) {
    const row = rawRows[i];
    const get = (idx: number) => (idx >= 0 ? (row[idx] || '').trim() : '');

    const name = get(idxName);
    const employeeId = get(idxEmpId);
    const id = get(idxUserId);
    const email = get(idxEmail);
    const mobile = get(idxMobile).replace(/\D/g, '');
    const department = get(idxDept);
    const roleRaw = get(idxRole);
    const role = resolveRole(roleRaw);
    const shift = get(idxShift) || 'Not assigned';
    const statusRaw = get(idxStatus).toLowerCase();
    const status: 'Active' | 'Inactive' = statusRaw === 'inactive' ? 'Inactive' : 'Active';

    // Skip fully blank rows
    if (!name && !employeeId && !id && !email && !mobile && !department && !roleRaw) continue;

    const errors: string[] = [];
    if (!name) errors.push('Full Name is required');
    if (!employeeId) errors.push('Employee ID is required');
    else if (existingEmpIds.has(employeeId.toLowerCase()) || seenEmpIds.has(employeeId.toLowerCase())) {
      errors.push('Duplicate Employee ID');
    }
    if (!id) errors.push('User ID is required');
    else if (existingIds.has(id.toLowerCase()) || seenIds.has(id.toLowerCase())) {
      errors.push('Duplicate User ID');
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('Valid Email is required');
    else if (existingEmails.has(email.toLowerCase()) || seenEmails.has(email.toLowerCase())) {
      errors.push('Duplicate Email');
    }
    if (!/^\d{10}$/.test(mobile)) errors.push('Mobile must be 10 digits');
    if (!department) errors.push('Department is required');
    if (!role) errors.push(`Invalid Role "${roleRaw || 'empty'}"`);

    if (id) seenIds.add(id.toLowerCase());
    if (email) seenEmails.add(email.toLowerCase());
    if (employeeId) seenEmpIds.add(employeeId.toLowerCase());

    results.push({
      rowNumber: i + 1,
      name,
      employeeId,
      id,
      email,
      mobile,
      department,
      roleRaw,
      role,
      shift,
      status,
      errors,
      valid: errors.length === 0,
    });
  }

  return results;
}
