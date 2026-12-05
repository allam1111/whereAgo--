import os
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from datetime import datetime

class ExcelExporter:
    """
    يقوم بإنشاء وتنسيق ملفات إكسيل احترافية للبيانات المستخرجة
    """
    def __init__(self, export_dir="data/exports"):
        self.export_dir = export_dir
        os.makedirs(self.export_dir, exist_ok=True)

    def style_worksheet(self, ws, title="بيانات الأماكن المستخرجة"):
        # Header Colors & Fonts
        header_fill = PatternFill(start_color="1E3A8A", end_color="1E3A8A", fill_type="solid") # Dark Blue
        header_font = Font(name="Arial", size=11, bold=True, color="FFFFFF")
        
        row_alt_fill = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid") # Light Grayish Blue
        
        border_thin = Border(
            left=Side(style='thin', color='E2E8F0'),
            right=Side(style='thin', color='E2E8F0'),
            top=Side(style='thin', color='E2E8F0'),
            bottom=Side(style='thin', color='E2E8F0')
        )

        align_center = Alignment(horizontal="center", vertical="center", wrap_text=True)
        align_right = Alignment(horizontal="right", vertical="center", wrap_text=True)

        # Apply header styling
        for col_num in range(1, ws.max_column + 1):
            cell = ws.cell(row=1, column=col_num)
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = align_center
            cell.border = border_thin
            ws.row_dimensions[1].height = 28

        # Apply data rows styling
        for row_num in range(2, ws.max_row + 1):
            is_alt = (row_num % 2 == 0)
            ws.row_dimensions[row_num].height = 24
            for col_num in range(1, ws.max_column + 1):
                cell = ws.cell(row=row_num, column=col_num)
                cell.border = border_thin
                cell.font = Font(name="Arial", size=10)
                
                if is_alt:
                    cell.fill = row_alt_fill
                
                # Make URLs clickable
                val_str = str(cell.value or "")
                if val_str.startswith("http://") or val_str.startswith("https://"):
                    cell.hyperlink = val_str
                    cell.font = Font(name="Arial", size=10, color="2563EB", underline="single")
                    cell.alignment = align_center
                elif col_num in [1, 4, 5, 7]: # الرقم، التقييم، عدد المراجعات، رقم الهاتف
                    cell.alignment = align_center
                    if col_num == 7:
                        cell.number_format = "@"
                else:
                    cell.alignment = align_right

        # Auto-adjust column widths
        for col in ws.columns:
            max_len = 0
            col_letter = get_column_letter(col[0].column)
            for cell in col:
                val = str(cell.value or "")
                if cell.hyperlink:
                    val = "رابط الخريطة"
                max_len = max(max_len, len(val))
            ws.column_dimensions[col_letter].width = max(min(max_len + 4, 45), 12)

    def export_to_excel(self, items_by_category, city_name, gov_name):
        """
        ينشئ ملف إكسيل يحتوي على شيت لكل فئة من الأماكن (كافيهات، مطاعم، مولات، إلخ)
        """
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        safe_city = city_name.replace(" ", "_").replace("/", "-")
        filename = f"Places_{gov_name}_{safe_city}_{timestamp}.xlsx"
        filepath = os.path.join(self.export_dir, filename)

        wb = openpyxl.Workbook()
        # Remove default sheet
        wb.remove(wb.active)

        headers = [
            "م", "اسم المكان", "النوع / التصنيف", "التقييم (Rating)", 
            "عدد المراجعات", "العنوان التفصيلي", "رقم الهاتف", 
            "الموقع الإلكتروني", "رابط خرائط جوجل", "رابط الصورة", "التكلفة",
            "خط العرض (Lat)", "خط الطول (Lng)"
        ]

        # First sheet: All places combined so details & phones appear immediately on open
        all_ws = wb.create_sheet(title="جميع الأماكن")
        all_ws.views.sheetView[0].rightToLeft = True
        all_ws.append(headers)

        # Second sheet: Total summary sheet
        summary_ws = wb.create_sheet(title="الملخص والإحصائيات")
        summary_ws.views.sheetView[0].rightToLeft = True
        summary_ws.append(["الفئة", "عدد الأماكن المستخرجة", "أماكن يتوفر لها رقم هاتف"])
        
        total_count = 0
        total_phones = 0
        all_idx = 0
        for category_name, places in items_by_category.items():
            count = len(places)
            phones_count = sum(1 for p in places if str(p.get("phone", "") or "").strip())
            total_count += count
            total_phones += phones_count
            summary_ws.append([category_name, count, phones_count])

            # Sheet for each category
            # Safe sheet title (max 30 chars, no special chars)
            safe_title = category_name[:28].replace(":", "").replace("/", "-")
            ws = wb.create_sheet(title=safe_title)
            ws.views.sheetView[0].rightToLeft = True
            ws.append(headers)

            for idx, p in enumerate(places, 1):
                all_idx += 1
                row_data = [
                    idx,
                    p.get("name", ""),
                    p.get("category", category_name),
                    p.get("rating", ""),
                    p.get("reviews_count", ""),
                    p.get("address", ""),
                    str(p.get("phone", "") or ""),
                    p.get("website", ""),
                    p.get("maps_url", ""),
                    p.get("image_url", ""),
                    p.get("price", 0) or 0,
                    p.get("lat", ""),
                    p.get("lng", "")
                ]
                ws.append(row_data)
                all_ws.append([all_idx, *row_data[1:]])
            
            self.style_worksheet(ws, title=category_name)

        self.style_worksheet(all_ws, title="جميع الأماكن")
        summary_ws.append(["الإجمالي الكلي", total_count, total_phones])
        self.style_worksheet(summary_ws, title="الملخص")

        wb.save(filepath)

        # Also auto-export JSON for website integration
        json_filename = filename.replace(".xlsx", ".json")
        json_filepath = os.path.join(self.export_dir, json_filename)
        import json
        with open(json_filepath, "w", encoding="utf-8") as jf:
            json.dump({
                "governorate": gov_name,
                "city": city_name,
                "total_places": total_count,
                "categories": items_by_category
            }, jf, ensure_ascii=False, indent=2)

        return filepath, filename

