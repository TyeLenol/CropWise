"""The planting plan as a page to print or share."""
from __future__ import annotations

import io


def pdf_bytes(saved, option):
    """Generate a report only from a previously validated, saved option."""
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
    from reportlab.lib.enums import TA_LEFT
    from xml.sax.saxutils import escape
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer,pagesize=A4,rightMargin=38,leftMargin=38,topMargin=40,bottomMargin=35,
                            title='Agronex rotation plan')
    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(name='CWTitle',parent=styles['Title'],fontSize=20,textColor=colors.HexColor('#194a33'),spaceAfter=13,alignment=TA_LEFT))
    styles.add(ParagraphStyle(name='CWText',parent=styles['BodyText'],fontSize=9,leading=14,spaceAfter=7))
    styles.add(ParagraphStyle(name='CWNote',parent=styles['BodyText'],fontSize=8,leading=11,textColor=colors.HexColor('#555f59')))
    story = [Paragraph('Agronex | Rotation plan',styles['CWTitle']),
             Paragraph(escape(option['name']),styles['Heading2']),
             Paragraph('Planning support only. No field soil or pathogen tests were performed. Verify every recommendation locally.',styles['CWNote']),Spacer(1,10)]
    rows = [[Paragraph(x,styles['CWText']) for x in ['Year / season','Crop / action','Plant / harvest','Reason / risk']]]
    for s in option['seasons']:
        detail = s['why']
        if s['riskNotes']:detail += ' Caution: ' + ' '.join(s['riskNotes'])
        rows.append([Paragraph(escape(str(s['year'])+' '+s['season']),styles['CWNote']),
                     Paragraph(escape(s['cropName']),styles['CWText']),
                     Paragraph(escape((s['plantingWindow'] or 'Rest') + ' / ' + (s['harvestWindow'] or s['monthRange'])),styles['CWNote']),
                     Paragraph(escape(detail[:550]),styles['CWNote'])])
    table = Table(rows,colWidths=[76,90,114,235],repeatRows=1,hAlign='LEFT')
    table.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#d7eadb')),
                               ('GRID',(0,0),(-1,-1),.3,colors.HexColor('#c9d7ce')),
                               ('VALIGN',(0,0),(-1,-1),'TOP'),('TOPPADDING',(0,0),(-1,-1),8),('BOTTOMPADDING',(0,0),(-1,-1),8)]))
    story.append(table)
    story.append(Spacer(1,13))
    story.append(Paragraph('Soil-health planning index: '+str(option['soilHealth']['index'])+'/100. This is not a measured soil-quality score.',styles['CWText']))
    for tip in ('Use local variety spacing guidance; this app does not prescribe spacing without a verified source.',
                'NASA POWER climate values are monthly historical averages, not future forecasts or direct soil measurements.',
                'Crop thresholds in this project have not yet been independently validated against authoritative crop requirements.'):
        story.append(Paragraph(escape(tip),styles['CWNote']))
    doc.build(story)
    return buffer.getvalue()
