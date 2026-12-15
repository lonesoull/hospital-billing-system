"""Builds excel/template.xlsx: the formula workbook the website fills with live data.

Data rows are empty, pre-formatted input cells. The website's "Download Excel workbook"
button writes values into those cells only; every total stays an Excel formula.
Run: python3 excel/build_template.py
"""
import datetime as dt
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.chart import BarChart, Reference
from openpyxl.formatting.rule import CellIsRule, FormulaRule
from openpyxl.workbook.properties import CalcProperties

OUT = Path(__file__).with_name('template.xlsx')
F = 'Arial'
NAVY, ACC = '0B1F4B', 'E0115F'
INR = '[>=10000000]"₹"##\\,##\\,##\\,##0.00;[>=100000]"₹"##\\,##\\,##0.00;"₹"##,##0.00'
DATE = 'dd-mmm-yyyy'
DC_LAST = 2004   # Daily Collection rows 5..2004  (2000 entries)
BR_LAST = 2004   # Bill Register rows 5..2004      (2000 bills)
TC_LAST = 206    # TPA Claims rows 7..206          (200 claims)

thin = Side(style='thin', color='D0D5DF')
BOX = Border(left=thin, right=thin, top=thin, bottom=thin)
def fnt(bold=False, color='111827', size=10, italic=False): return Font(name=F, bold=bold, color=color, size=size, italic=italic)
BLUE, BLACK, GREEN = fnt(color='0000FF'), fnt(), fnt(color='008000')
HDR = PatternFill('solid', fgColor=NAVY)
IN_FILL = PatternFill('solid', fgColor='FFF7CC')

def title(ws, t, sub):
    ws['A1'] = t; ws['A1'].font = Font(name=F, bold=True, size=16, color=NAVY)
    ws['A2'] = sub; ws['A2'].font = fnt(color='5B6478', italic=True)
def header(ws, row, cols, start=1):
    for i, h in enumerate(cols):
        c = ws.cell(row=row, column=start + i, value=h)
        c.font = Font(name=F, bold=True, color='FFFFFF', size=10); c.fill = HDR; c.border = BOX
        c.alignment = Alignment(wrap_text=True, vertical='center')
def widths(ws, w):
    for k, v in w.items(): ws.column_dimensions[k].width = v
def inp(cell, fmt=None, fill=False):
    cell.font = BLUE; cell.border = BOX
    if fmt: cell.number_format = fmt
    if fill: cell.fill = IN_FILL

wb = Workbook()
wb.calculation = CalcProperties(fullCalcOnLoad=True)

# ---------------- Lists
L = wb.active; L.title = 'Lists'
LISTS = {
    'Mode': ['Cash', 'Card', 'UPI', 'Cheque', 'Online'],
    'Kind': ['Bill payment', 'Advance', 'Final settlement', 'Due collection', 'Refund'],
    'Department': ['OPD', 'Emergency', 'Diagnostics', 'Pharmacy', 'In-patient'],
    'Status': ['Submitted', 'Query raised', 'Approved', 'Enhancement requested', 'Final bill sent', 'Final approved', 'Settled', 'Rejected'],
    'Insurer': ['Star Health', 'New India Assurance', 'United India Insurance', 'HDFC ERGO', 'ICICI Lombard', 'Niva Bupa', 'Care Health', 'CMCHIS (Tamil Nadu)', 'PM-JAY (Ayushman Bharat)'],
    'Payer': ['Self pay', 'Insurance / TPA', 'Corporate', 'Government scheme'],
    'Bill status': ['Active', 'Cancelled'],
}
title(L, 'Lists', 'Options for the dropdowns. These names must match the billing system exactly – add new options at the bottom, do not rename existing ones.')
for j, (k, v) in enumerate(LISTS.items()):
    header(L, 4, [k], j + 1)
    for i, x in enumerate(v): L.cell(row=5 + i, column=j + 1, value=x).font = BLUE
    L.column_dimensions[chr(65 + j)].width = 26
def lref(k):
    c = chr(65 + list(LISTS).index(k)); return f'Lists!${c}$5:${c}$60'

# ---------------- Daily Collection
D = wb.create_sheet('Daily Collection', 0)
title(D, 'Daily collection register', 'One row per receipt or refund. Filled by the billing system\'s "Download Excel workbook" button; rows can also be typed in. Net (₹) is calculated.')
header(D, 4, ['Date', 'Time', 'Receipt / refund no', 'UHID', 'Patient name', 'Department', 'Kind', 'Payment mode', 'Reference (card / UPI / cheque / UTR)', 'Amount (₹)', 'Net (₹)', 'Cashier', 'Against bill / admission'])
D.row_dimensions[4].height = 32
for r in range(5, DC_LAST + 1):
    for col in range(1, 14):
        c = D.cell(row=r, column=col)
        if col == 11:
            c.value = f'=IF(J{r}="","",IF(G{r}="Refund",-J{r},J{r}))'; c.font = BLACK; c.number_format = INR; c.border = BOX
        else:
            inp(c, DATE if col == 1 else INR if col == 10 else None)
widths(D, {'A': 13, 'B': 8, 'C': 18, 'D': 11, 'E': 22, 'F': 13, 'G': 17, 'H': 13, 'I': 24, 'J': 14, 'K': 14, 'L': 12, 'M': 18})
D.freeze_panes = 'A5'; D.auto_filter.ref = f'A4:M{DC_LAST}'
for k, col in (('Department', 'F'), ('Kind', 'G'), ('Mode', 'H')):
    dv = DataValidation(type='list', formula1='=' + lref(k), allow_blank=True); D.add_data_validation(dv); dv.add(f'{col}5:{col}{DC_LAST}')
RNG = lambda c: f"'Daily Collection'!${c}$5:${c}${DC_LAST}"

# ---------------- Bill Register
B = wb.create_sheet('Bill Register', 1)
title(B, 'Bill register (billed revenue)', 'One row per bill raised, paid or not. Department is the billing counter (OPD, Emergency, Diagnostics, Pharmacy, In-patient). Cancelled bills stay listed but are left out of revenue.')
header(B, 4, ['Date', 'Time', 'Bill no', 'UHID', 'Patient name', 'Department', 'Payer', 'Gross (₹)', 'Discount (₹)', 'Returns (₹)', 'Net (₹)', 'Status', 'Prepared by'])
B.row_dimensions[4].height = 30
for r in range(5, BR_LAST + 1):
    for col in range(1, 14):
        c = B.cell(row=r, column=col)
        if col == 11:
            c.value = f'=IF(H{r}="","",H{r}-I{r}-J{r})'; c.font = BLACK; c.number_format = INR; c.border = BOX
        else:
            inp(c, DATE if col == 1 else INR if col in (8, 9, 10) else None)
for k, col in (('Department', 'F'), ('Payer', 'G'), ('Bill status', 'L')):
    dv = DataValidation(type='list', formula1='=' + lref(k), allow_blank=True); B.add_data_validation(dv); dv.add(f'{col}5:{col}{BR_LAST}')
B.conditional_formatting.add(f'A5:M{BR_LAST}', FormulaRule(formula=['$L5="Cancelled"'], font=Font(name=F, color='9AA0AA', strike=True)))
widths(B, {'A': 13, 'B': 8, 'C': 17, 'D': 11, 'E': 22, 'F': 13, 'G': 18, 'H': 14, 'I': 13, 'J': 12, 'K': 14, 'L': 11, 'M': 12})
B.freeze_panes = 'A5'; B.auto_filter.ref = f'A4:M{BR_LAST}'
BRG = lambda c: f"'Bill Register'!${c}$5:${c}${BR_LAST}"

# ---------------- Day-End Reconciliation
R = wb.create_sheet('Day-End Reconciliation', 2)
title(R, 'Day-end cash & collection reconciliation', 'Expected amounts come from the Daily Collection register. Enter the actual figures from the cash count and settlement slips in the yellow cells.')
for a, lbl in (('A4', 'Date'), ('A5', 'Opening cash float (₹)'), ('A6', 'Cashier(s)')): R[a] = lbl; R[a].font = fnt(bold=True)
inp(R['B4'], DATE, True); inp(R['B5'], INR, True); inp(R['B6'], None, True)
header(R, 8, ['Payment mode', 'Received (₹)', 'Refunded (₹)', 'Net expected (₹)', 'Actual (₹)', 'Variance (₹)', 'Status', 'Where "Actual" comes from'])
SRC = {'Cash': 'Cash count below, minus opening float', 'Card': 'POS terminal settlement slip', 'UPI': 'UPI merchant app / bank statement', 'Cheque': 'Cheque deposit slip', 'Online': 'Bank statement (NEFT / RTGS / UTR)'}
MODES = LISTS['Mode']
DEN = [500, 200, 100, 50, 20, 10, 5, 2, 1]
tr = 9 + len(MODES)            # total row 14
dr = tr + 3                    # denomination header row 17
d_first, d_last = dr + 1, dr + len(DEN)   # 18..26
d_tot = d_last + 1             # 27
for i, m in enumerate(MODES):
    r = 9 + i
    R.cell(row=r, column=1, value=m).font = fnt(bold=True)
    R.cell(row=r, column=2, value=f'=SUMIFS({RNG("J")},{RNG("A")},$B$4,{RNG("H")},$A{r},{RNG("G")},"<>Refund")').font = GREEN
    R.cell(row=r, column=3, value=f'=SUMIFS({RNG("J")},{RNG("A")},$B$4,{RNG("H")},$A{r},{RNG("G")},"Refund")').font = GREEN
    R.cell(row=r, column=4, value=f'=B{r}-C{r}')
    if m == 'Cash':
        R.cell(row=r, column=5, value=f'=IF(COUNT(B{d_first}:B{d_last})=0,"",C{d_tot}-$B$5)')
    else:
        inp(R.cell(row=r, column=5), INR, True)
    R.cell(row=r, column=6, value=f'=IF(E{r}="","",E{r}-D{r})')
    R.cell(row=r, column=7, value=f'=IF(E{r}="","Enter actual",IF(ABS(F{r})<0.005,"Tallied",IF(F{r}<0,"Short","Excess")))')
    R.cell(row=r, column=8, value=SRC[m]).font = fnt(color='5B6478', size=9)
    for c in range(2, 7):
        R.cell(row=r, column=c).number_format = INR; R.cell(row=r, column=c).border = BOX
R.cell(row=tr, column=1, value='Total').font = fnt(bold=True)
for c, col in ((2, 'B'), (3, 'C'), (4, 'D')):
    x = R.cell(row=tr, column=c, value=f'=SUM({col}9:{col}{tr-1})'); x.font = fnt(bold=True); x.number_format = INR
R.cell(row=tr, column=5, value=f'=IF(COUNTBLANK(E9:E{tr-1})>0,"",SUM(E9:E{tr-1}))').number_format = INR
R.cell(row=tr, column=6, value=f'=IF(E{tr}="","",E{tr}-D{tr})').number_format = INR
R.cell(row=tr, column=7, value=f'=IF(E{tr}="","Incomplete",IF(ABS(F{tr})<0.005,"Tallied",IF(F{tr}<0,"Short","Excess")))').font = fnt(bold=True)
for c in range(5, 7): R.cell(row=tr, column=c).font = fnt(bold=True)
R.cell(row=dr - 1, column=1, value='Cash count by denomination').font = Font(name=F, bold=True, size=12, color=NAVY)
header(R, dr, ['Denomination (₹)', 'Count', 'Value (₹)'])
for i, d in enumerate(DEN):
    r = d_first + i
    R.cell(row=r, column=1, value=d).number_format = '"₹"0'
    inp(R.cell(row=r, column=2), '0', True)
    v = R.cell(row=r, column=3, value=f'=A{r}*B{r}'); v.number_format = INR; v.border = BOX
R.cell(row=d_tot, column=1, value='Cash in drawer').font = fnt(bold=True)
x = R.cell(row=d_tot, column=3, value=f'=SUM(C{d_first}:C{d_last})'); x.number_format = INR; x.font = fnt(bold=True)
R.cell(row=d_tot + 2, column=1, value='Remarks').font = fnt(bold=True)
R.merge_cells(start_row=d_tot + 2, start_column=2, end_row=d_tot + 2, end_column=8); inp(R.cell(row=d_tot + 2, column=2), None, True)
R.cell(row=d_tot + 4, column=1, value='Cashier signature').font = fnt(bold=True); R.cell(row=d_tot + 4, column=4, value='Accounts signature').font = fnt(bold=True)
widths(R, {'A': 26, 'B': 18, 'C': 15, 'D': 17, 'E': 15, 'F': 15, 'G': 13, 'H': 40})
for txt, col in (('"Short"', 'B4122B'), ('"Tallied"', '0A7A4B'), ('"Excess"', 'A95300'), ('"Enter actual"', 'A95300'), ('"Incomplete"', 'A95300')):
    R.conditional_formatting.add(f'G9:G{tr}', CellIsRule(operator='equal', formula=[txt], font=Font(name=F, bold=True, color=col)))

# ---------------- TPA Claims Tracker
T = wb.create_sheet('TPA Claims Tracker', 3)
title(T, 'TPA, insurance & scheme claims tracker', 'One row per cashless claim. Receivable = final approved minus received, TDS and disallowed; or the amount claimed while the final bill is with the insurer.')
T['A4'] = 'As of date'; T['A4'].font = fnt(bold=True); T['B4'] = '=TODAY()'; T['B4'].number_format = DATE; T['B4'].fill = IN_FILL
T['C4'] = 'Leave as =TODAY() or type a fixed date for a month-end report.'; T['C4'].font = fnt(color='5B6478', size=9, italic=True)
header(T, 6, ['Claim no', 'Patient name', 'UHID', 'Insurer / scheme', 'TPA', 'Admission date', 'Discharge date', 'Final bill sent on', 'Claimed (₹)', 'Final approved (₹)', 'Status', 'Settled on', 'Amount received (₹)', 'TDS (₹)', 'Disallowed (₹)', 'Receivable (₹)', 'Days outstanding', 'Ageing bucket', 'Remarks'])
T.row_dimensions[6].height = 34
for r in range(7, TC_LAST + 1):
    for col in range(1, 20):
        c = T.cell(row=r, column=col)
        if col == 16:
            c.value = f'=IF(A{r}="","",IF(K{r}="Rejected",0,IF(J{r}<>"",MAX(0,J{r}-M{r}-N{r}-O{r}),IF(K{r}="Final bill sent",N(I{r}),0))))'; c.number_format = INR; c.border = BOX; c.font = BLACK
        elif col == 17:
            c.value = f'=IF(OR(A{r}="",H{r}=""),"",$B$4-H{r})'; c.number_format = '0'; c.border = BOX; c.font = BLACK
        elif col == 18:
            c.value = f'=IF(OR(Q{r}="",N(P{r})=0),"",IF(Q{r}<=30,"0-30 days",IF(Q{r}<=60,"31-60 days",IF(Q{r}<=90,"61-90 days","Over 90 days"))))'; c.border = BOX; c.font = BLACK
        else:
            inp(c, DATE if col in (6, 7, 8, 12) else INR if col in (9, 10, 13, 14, 15) else None)
dv = DataValidation(type='list', formula1='=' + lref('Status'), allow_blank=True); T.add_data_validation(dv); dv.add(f'K7:K{TC_LAST}')
T.conditional_formatting.add(f'R7:R{TC_LAST}', CellIsRule(operator='equal', formula=['"Over 90 days"'], font=Font(name=F, bold=True, color='B4122B')))
T.conditional_formatting.add(f'R7:R{TC_LAST}', CellIsRule(operator='equal', formula=['"61-90 days"'], font=Font(name=F, bold=True, color='A95300')))
widths(T, {'A': 15, 'B': 18, 'C': 11, 'D': 24, 'E': 18, 'F': 12, 'G': 12, 'H': 12, 'I': 14, 'J': 14, 'K': 20, 'L': 12, 'M': 15, 'N': 11, 'O': 12, 'P': 15, 'Q': 11, 'R': 13, 'S': 34})
T.freeze_panes = 'C7'; T.auto_filter.ref = f'A6:S{TC_LAST}'
TR = lambda c: f"'TPA Claims Tracker'!${c}$7:${c}${TC_LAST}"

# ---------------- MIS Summary
M = wb.create_sheet('MIS Summary', 4)
title(M, 'Monthly MIS – billing & collection', 'Choose the month (yellow). Everything else is calculated from the Daily Collection, Bill Register and TPA Claims Tracker sheets.')
M['A4'] = 'Month (any date in the month)'; M['A4'].font = fnt(bold=True); inp(M['B4'], 'mmm-yyyy', True)
M['A5'] = 'From'; M['B5'] = '=DATE(YEAR(B4),MONTH(B4),1)'; M['A6'] = 'To'; M['B6'] = '=EOMONTH(B4,0)'
M['B5'].number_format = DATE; M['B6'].number_format = DATE
INM = lambda rng: f'{rng("A")},">="&$B$5,{rng("A")},"<="&$B$6'
header(M, 8, ['Collection', 'Value'])
K1 = [('Gross receipts (₹)', f'=SUMIFS({RNG("J")},{INM(RNG)},{RNG("G")},"<>Refund")', INR),
      ('Refunds (₹)', f'=SUMIFS({RNG("J")},{INM(RNG)},{RNG("G")},"Refund")', INR),
      ('Net collection (₹)', '=B9-B10', INR),
      ('Receipts issued', f'=COUNTIFS({INM(RNG)},{RNG("G")},"<>Refund")', '0'),
      ('Refunds issued', f'=COUNTIFS({INM(RNG)},{RNG("G")},"Refund")', '0'),
      ('Non-cash share of net collection', '=IFERROR(1-D17/B11,0)', '0.0%')]
for i, (l, fm, nf) in enumerate(K1):
    r = 9 + i; M.cell(row=r, column=1, value=l).border = BOX; c = M.cell(row=r, column=2, value=fm); c.number_format = nf; c.border = BOX
header(M, 16, ['Payment mode', 'Received (₹)', 'Refunded (₹)', 'Net (₹)', 'Share'])
for i, m in enumerate(MODES):
    r = 17 + i; M.cell(row=r, column=1, value=m)
    M.cell(row=r, column=2, value=f'=SUMIFS({RNG("J")},{INM(RNG)},{RNG("H")},$A{r},{RNG("G")},"<>Refund")').number_format = INR
    M.cell(row=r, column=3, value=f'=SUMIFS({RNG("J")},{INM(RNG)},{RNG("H")},$A{r},{RNG("G")},"Refund")').number_format = INR
    M.cell(row=r, column=4, value=f'=B{r}-C{r}').number_format = INR
    M.cell(row=r, column=5, value=f'=IFERROR(D{r}/$B$11,0)').number_format = '0.0%'
    for c in range(1, 6): M.cell(row=r, column=c).border = BOX
header(M, 24, ['Billing', 'Value'])
K2 = [('Bills raised', f'=COUNTIFS({INM(BRG)},{BRG("L")},"Active")', '0'),
      ('Cancelled bills', f'=COUNTIFS({INM(BRG)},{BRG("L")},"Cancelled")', '0'),
      ('Gross billed (₹)', f'=SUMIFS({BRG("H")},{INM(BRG)},{BRG("L")},"Active")', INR),
      ('Discounts (₹)', f'=SUMIFS({BRG("I")},{INM(BRG)},{BRG("L")},"Active")', INR),
      ('Returns (₹)', f'=SUMIFS({BRG("J")},{INM(BRG)},{BRG("L")},"Active")', INR),
      ('Net billed revenue (₹)', '=B27-B28-B29', INR),
      ('Net collected (₹)', '=B11', INR),
      ('Collected as % of billed', '=IFERROR(B31/B30,0)', '0.0%')]
for i, (l, fm, nf) in enumerate(K2):
    r = 25 + i; M.cell(row=r, column=1, value=l).border = BOX; c = M.cell(row=r, column=2, value=fm); c.number_format = nf; c.border = BOX
header(M, 34, ['Department', 'Bills', 'Net billed (₹)', 'Net collected (₹)', 'Share of billed'])
for i, d in enumerate(LISTS['Department']):
    r = 35 + i; M.cell(row=r, column=1, value=d)
    M.cell(row=r, column=2, value=f'=COUNTIFS({INM(BRG)},{BRG("F")},$A{r},{BRG("L")},"Active")')
    M.cell(row=r, column=3, value=f'=SUMIFS({BRG("K")},{INM(BRG)},{BRG("F")},$A{r},{BRG("L")},"Active")').number_format = INR
    M.cell(row=r, column=4, value=f'=SUMIFS({RNG("K")},{INM(RNG)},{RNG("F")},$A{r})').number_format = INR
    M.cell(row=r, column=5, value=f'=IFERROR(C{r}/$B$30,0)').number_format = '0.0%'
    for c in range(1, 6): M.cell(row=r, column=c).border = BOX
header(M, 42, ['Payer', 'Bills', 'Net billed (₹)', 'Share'])
for i, p in enumerate(LISTS['Payer']):
    r = 43 + i; M.cell(row=r, column=1, value=p)
    M.cell(row=r, column=2, value=f'=COUNTIFS({INM(BRG)},{BRG("G")},$A{r},{BRG("L")},"Active")')
    M.cell(row=r, column=3, value=f'=SUMIFS({BRG("K")},{INM(BRG)},{BRG("G")},$A{r},{BRG("L")},"Active")').number_format = INR
    M.cell(row=r, column=4, value=f'=IFERROR(C{r}/$B$30,0)').number_format = '0.0%'
    for c in range(1, 5): M.cell(row=r, column=c).border = BOX
header(M, 49, ['TPA / scheme claims', 'Value'])
K3 = [('Receivable from insurers & schemes (₹)', f'=SUM({TR("P")})', INR),
      ('Receivable over 60 days (₹)', f'=SUMIFS({TR("P")},{TR("R")},"61-90 days")+SUMIFS({TR("P")},{TR("R")},"Over 90 days")', INR),
      ('Claims awaiting insurer decision', f'=COUNTIFS({TR("K")},"Submitted")+COUNTIFS({TR("K")},"Query raised")+COUNTIFS({TR("K")},"Enhancement requested")', '0'),
      ('Settled: received (₹)', f'=SUM({TR("M")})', INR),
      ('Settled: TDS (₹)', f'=SUM({TR("N")})', INR),
      ('Settled: disallowed (₹)', f'=SUM({TR("O")})', INR)]
for i, (l, fm, nf) in enumerate(K3):
    r = 50 + i; M.cell(row=r, column=1, value=l).border = BOX; c = M.cell(row=r, column=2, value=fm); c.number_format = nf; c.border = BOX; c.font = GREEN
header(M, 58, ['Date', 'Net collection (₹)', 'Net billed (₹)'])
for i in range(31):
    r = 59 + i
    M.cell(row=r, column=1, value=f'=IF($B$5+{i}>$B$6,"",$B$5+{i})').number_format = 'dd-mmm'
    M.cell(row=r, column=2, value=f'=IF(A{r}="","",SUMIFS({RNG("K")},{RNG("A")},A{r}))').number_format = INR
    M.cell(row=r, column=3, value=f'=IF(A{r}="","",SUMIFS({BRG("K")},{BRG("A")},A{r},{BRG("L")},"Active"))').number_format = INR
widths(M, {'A': 38, 'B': 18, 'C': 17, 'D': 17, 'E': 13})
def chart(kind, ttl, data, cats, anchor, colors, legend=False):
    ch = BarChart(); ch.type = kind; ch.title = ttl
    ch.add_data(data, titles_from_data=True); ch.set_categories(cats)
    ch.height = 7.5; ch.width = 17; ch.roundedCorners = False; ch.x_axis.delete = False; ch.y_axis.delete = False
    ch.title.overlay = False; ch.y_axis.numFmt = '#,##0'; ch.y_axis.majorGridlines = None
    if legend: ch.legend.position = 'b'; ch.legend.overlay = False
    else: ch.legend = None
    for s, col in zip(ch.series, colors): s.graphicalProperties.solidFill = col
    M.add_chart(ch, anchor)
chart('col', 'Net collection by payment mode', Reference(M, min_col=4, min_row=16, max_row=21), Reference(M, min_col=1, min_row=17, max_row=21), 'G8', [ACC])
chart('bar', 'Billed vs collected by department', Reference(M, min_col=3, max_col=4, min_row=34, max_row=39), Reference(M, min_col=1, min_row=35, max_row=39), 'G24', [NAVY, ACC], legend=True)
chart('col', 'Daily net billed vs collected', Reference(M, min_col=2, max_col=3, min_row=58, max_row=89), Reference(M, min_col=1, min_row=59, max_row=89), 'G42', [ACC, NAVY], legend=True)

# ---------------- Read me
RM = wb.create_sheet('Read me', 0)
title(RM, 'Hospital billing desk workbook', 'Daily collection, bill register, day-end reconciliation, TPA claim tracking and monthly MIS for a hospital billing counter.')
LINES = [('How it is filled', None),
         ('Automatic', 'In the billing system, open Reports & MIS and click "Download Excel workbook". Every receipt, refund, bill and claim is written into this file; all totals are Excel formulas.'),
         ('By hand', 'Rows can also be typed into the blue columns. Use the dropdowns so names match the lists exactly.'),
         ('Sheets', None),
         ('Daily Collection', 'Every receipt and refund. Refunds use Kind = "Refund" with a positive amount; Net turns them negative.'),
         ('Bill Register', 'Every bill raised, paid or not, with gross, discount, medicine returns and net. Cancelled bills are listed but excluded from revenue.'),
         ('Day-End Reconciliation', 'Expected collection by payment mode for the date in B4. Enter the cash count and the card / UPI / cheque / online settlement totals to see the variance.'),
         ('TPA Claims Tracker', 'Each cashless insurance or scheme claim with receivable, days outstanding and ageing as of the date in B4.'),
         ('MIS Summary', 'Pick a month: collection by mode, billed vs collected by department and payer, claims receivable and the daily trend, with charts.'),
         ('Cell colours', None),
         ('Blue text', 'Values (filled by the system or typed in).'),
         ('Black text', 'Formulas – do not overwrite.'),
         ('Green text', 'Formulas pulling from another sheet.'),
         ('Yellow fill', 'Figures to enter by hand (actual cash and settlements, month, date).')]
r = 4
for a, b in LINES:
    if b is None:
        RM.cell(row=r, column=1, value=a).font = Font(name=F, bold=True, size=12, color=NAVY); r += 1; continue
    ca = RM.cell(row=r, column=1, value=a); ca.font = fnt(bold=True); ca.alignment = Alignment(vertical='top')
    cb = RM.cell(row=r, column=2, value=b); cb.font = BLUE if a == 'Blue text' else GREEN if a == 'Green text' else fnt(); cb.alignment = Alignment(wrap_text=True, vertical='top')
    if a == 'Yellow fill': cb.fill = IN_FILL
    r += 1
RM.cell(row=r + 1, column=1, value='Generated on').font = fnt(bold=True)
RM.cell(row=r + 1, column=2).font = BLUE   # B{r+1}: filled by the system with the export date and time
widths(RM, {'A': 26, 'B': 100})
for ws in wb.worksheets:
    ws.sheet_view.showGridLines = ws.title in ('Daily Collection', 'Bill Register', 'TPA Claims Tracker')
wb.active = 0
wb.save(OUT)
print('saved', OUT, 'generated-on cell: Read me!B' + str(r + 1))
