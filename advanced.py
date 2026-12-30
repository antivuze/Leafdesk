"""Offline smoke tests. Run from the repository root after building."""
import os, tempfile, zipfile
from pathlib import Path
import fitz
from playwright.sync_api import sync_playwright
with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROME_BIN'),args=['--disable-gpu'])
 p=b.new_page(viewport={'width':1250,'height':820},offline=True)
 p.set_default_timeout(12000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda m:print(m.text[:160]) if m.type=='error' else None)
 p.goto(Path('Leafdesk.html').resolve().as_uri())
 def ready():
  p.wait_for_selector('#busy',state='hidden')
  p.wait_for_selector('#paper',state='visible')
 def export(fmt='pdf',mode='standard',pages=''):
  p.click('#export');p.select_option('#format',fmt);(p.select_option('#mode',mode) if p.is_visible('#mode') else None);p.fill('#range',pages)
  with p.expect_download() as ev:p.click('#foot button')
  d=ev.value
  out=Path(temp)/d.suggested_filename
  d.save_as(out);return out
 import docx,openpyxl,pptx
 p.set_default_timeout(26000)
 def load(path):
  p.reload()
  p.set_input_files('#files',path);ready()
 def command(s):
  p.click('#more');p.click('[title="'+s+'"]')
 src=Path(temp)/'fixture.pdf'
 pdf=fitz.open()
 for t in ['Hello world','Another page','Final page']:
  page=pdf.new_page(width=400,height=280);page.insert_text((28,68),t,fontsize=32);page.insert_text((28,130),'Testing document tools',fontsize=20)
 pdf.save(src);pdf.close()
 load(src)
 p.fill('#current','99');p.press('#current','Tab');assert p.input_value('#current')=='1'
 for token,expected in [('3-1',3),('even',1),('odd',2)]:
  with fitz.open(export(pages=token)) as d:assert len(d)==expected
 print('Page validation and reverse, odd and even exports OK')
 word=export('docx')
 assert docx.Document(word).paragraphs[0].text=='Hello world'
 sheet=export('xlsx')
 assert openpyxl.load_workbook(sheet).active.cell(2,2).value=='Hello world'
 slides=export('pptx')
 assert len(pptx.Presentation(slides).slides)==3
 print('Office exports OK')
 command('Compare pages');p.click('#foot button')
 p.locator('#diffResult').filter(has_text='%').wait_for()
 p.fill('#rightPage','1');p.click('#foot button')
 p.locator('#diffResult').filter(has_text='No visible').wait_for()
 p.click('#close');print('Visual comparison OK')
 command('Recognize text (OCR)');p.click('#foot button');p.wait_for_selector('#recognized, #ocrInfo:visible + button, #foot button:enabled')
 if not p.locator('#recognized').count():raise Exception(p.inner_text('#ocrInfo'))
 print('OCR',p.input_value('#recognized'));assert 'Hello' in p.input_value('#recognized');p.click('#close')
 p.click('#export');p.check('#secure')
 for k in ['#pass1','#pass2']:p.fill(k,'leafdesk-test')
 with p.expect_download() as ev:p.click('#foot button')
 locked=Path(temp)/'protected.pdf';ev.value.save_as(locked)
 with fitz.open(locked) as d:assert d.needs_pass and d.authenticate('leafdesk-test')
 p.reload();p.set_input_files('#files',locked);p.fill('#unlock','leafdesk-test');p.click('#foot button');ready()
 print('Password round trip OK')
 textdeck=pptx.Presentation();textdeck.slides.add_slide(textdeck.slide_layouts[0]).shapes.title.text='Heading';slides=Path(temp)/'textdeck.pptx';textdeck.save(slides)
 for fn in [word,sheet,slides]:
  load(fn);assert int(p.inner_text('#count'))>=1
 print('Office import OK')
 load(src);command('Organize pages');p.fill('#subset','3,1');p.click('#foot button');ready()
 assert p.inner_text('#count')=='2'
 p.click('#undo');ready();assert p.inner_text('#count')=='3'
 print('Bulk edits OK')
 assert not errors,errors
 p.reload()
 with p.expect_file_chooser() as fc:
  p.click('#catalog');p.click('#catalogGrid [title="Repair"]')
 fc.value.set_files(src);ready()
 assert p.inner_text('#count')=='3'
 print('PDF rebuild OK')
 web=Path(temp)/'text.html';web.write_text('<p>Example</p><script>throw Error("unexpected script")</script>')
 load(web);assert p.inner_text('#count')=='1'
 p.click('#tools [title="Redact"]')
 a=p.locator('#layer').bounding_box();p.mouse.move(a['x']+8,a['y']+12);p.mouse.down();p.mouse.move(a['x']+200,a['y']+100);p.mouse.up()
 p.click('#export');p.select_option('#format','docx');p.click('#foot button')
 p.locator('#toast').filter(has_text='disabled').wait_for()
 assert not errors,errors
 print('HTML text import and covered text safeguards OK')
 b.close()
