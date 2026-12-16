with open('server.ts', 'r', encoding='utf-8') as f:
    content = f.read()

target = '''   - QUY TẮC BẮT BUỘC ĐỂ KHÔNG BỊ NGƯỢC HÌNH, NGƯỢC GIÁ TRỊ VÀ LỘN NGƯỢC CHỮ SỐ TRÊN ĐỒ THỊ:
     + TUYỆT ĐỐI KHÔNG dùng transform="scale(1, -1)" hay transform="scaleY(-1)" trên bất kỳ thẻ nào vì sẽ làm toàn bộ chữ và số BỊ LỘN NGƯỢC ĐẦU (UPSIDE DOWN) VÀ NGƯỢC GIÁ TRỊ!
     + Sử dụng hệ tọa độ SVG tự nhiên với gốc O(60, 200) ở góc dưới bên trái màn hình:
       * Trục hoành (thời gian t hoặc biến x): vẽ đường thẳng từ (60, 200) sang phải đến (360, 200), mũi tên chỉ sang phải, nhãn "t (s)" ở (365, 205). Các vạch chia và số (0, 2, 4, 6...) viết bằng thẻ <text x="..." y="218" text-anchor="middle" font-family=\'Times New Roman\', serif" font-size="13">2</text> bình thường, xuôi chiều từ trái qua phải.
       * Trục tung (quãng đường s, vận tốc v hoặc biến y): vẽ đường thẳng từ gốc (60, 200) thẳng lên trên đến (60, 25), mũi tên chỉ lên trên, nhãn "s (m)" ở (45, 20).
       * CẢNH BÁO ĐẶC BIỆT VỀ GIÁ TRỊ TRỤC TUNG: Trong SVG, toạ độ y càng NHỎ thì càng ở TRÊN CAO. Do đó:
         - Gốc O (giá trị 0): toạ độ y = 200 (ở dưới đáy) -> <text x="45" y="205" text-anchor="end" font-family=\'Times New Roman\', serif" font-size="13">0</text>
         - Giá trị tăng dần 4, 8, 12: toạ độ y PHẢI GIẢM DẦN tương ứng 155, 110, 65!
           Ví dụ: số 4 tại y=155; số 8 tại y=110; số 12 tại y=65 (ở trên đỉnh gần mũi tên).
         - TUYỆT ĐỐI KHÔNG ghi số 12 ở y=155 và số 4 ở y=65 -> SẼ BỊ NGƯỢC GIÁ TRỊ!
       * Đường đồ thị chuyển động / đồng biến: vẽ từ gốc (60, 200) đi dốc LÊN đến điểm cao (ví dụ: (300, 65)).
       * Toàn bộ chữ và số đều thẳng đứng, xuôi mắt nhìn, font-family=\'Times New Roman\', serif", nền trắng.'''

replacement = '''   - QUY TẮC BẮT BUỘC ĐỂ KHÔNG BỊ NGƯỢC HÌNH, NGƯỢC GIÁ TRỊ VÀ LỘN NGƯỢC CHỮ SỐ TRÊN ĐỒ THỊ:
     + TUYỆT ĐỐI KHÔNG dùng transform="scale(1, -1)" hay transform="scaleY(-1)" trên bất kỳ thẻ nào vì sẽ làm toàn bộ chữ và số BỊ LỘN NGƯỢC ĐẦU (UPSIDE DOWN) VÀ NGƯỢC GIÁ TRỊ!
     + Sử dụng hệ tọa độ SVG tự nhiên với gốc O(60, 200) ở góc dưới bên trái màn hình:
       * Trục hoành (thời gian t hoặc biến x): vẽ đường thẳng từ (60, 200) sang phải đến (380, 200), mũi tên chỉ sang phải, nhãn "t (s)" hoặc "x" ở (385, 204). Các vạch chia và số (2, 4, 6...) viết bằng thẻ <text x="..." y="218" text-anchor="middle" font-family=\'Times New Roman\', serif" font-size="13">2</text> bình thường, xuôi chiều từ trái qua phải (ví dụ: vạch 2 tại x=130, vạch 4 tại x=200, vạch 6 tại x=270).
       * Trục tung (quãng đường s, vận tốc v hoặc biến y): vẽ đường thẳng từ gốc (60, 200) thẳng lên trên đến (60, 20), mũi tên chỉ lên trên, nhãn "s (m)" hoặc "y" ở (45, 20).
       * CẢNH BÁO ĐẶC BIỆT VỀ GIÁ TRỊ TRỤC TUNG: Trong SVG, toạ độ y càng NHỎ thì càng ở TRÊN CAO. Do đó:
         - Gốc O (giá trị 0): toạ độ y = 200 (ở dưới đáy) -> <text x="45" y="205" text-anchor="end" font-family=\'Times New Roman\', serif" font-size="13">0</text>
         - Giá trị tăng dần 2, 4, 8: toạ độ y PHẢI GIẢM DẦN tương ứng 160, 120, 40! (Ví dụ: số 2 tại y=160; số 4 tại y=120; số 8 tại y=40).
         - TUYỆT ĐỐI KHÔNG ghi số 8 ở y=160 và số 2 ở y=40 -> SẼ BỊ NGƯỢC GIÁ TRỊ!
     + ĐẶC BIỆT: TÍNH CHÍNH XÁC TUYỆT ĐỐI CỦA GIAO ĐIỂM TỌA ĐỘ VÀ ĐƯỜNG ĐỒ THỊ:
       * Nếu đề bài hoặc đồ thị có điểm tọa độ (2, 4) [ví dụ t = 2s, s = 4m hoặc x = 2, y = 4]:
         - Giao điểm này BẮT BUỘC có toạ độ pixel chính xác là (X=130, Y=120).
         - Nét đứt gióng tọa độ BẮT BUỘC nối chính xác từ trục hoành lên (130, 120) và từ trục tung sang (130, 120):
           <line x1="130" y1="200" x2="130" y2="120" stroke="#94a3b8" stroke-dasharray="4,4"/>
           <line x1="60" y1="120" x2="130" y2="120" stroke="#94a3b8" stroke-dasharray="4,4"/>
         - ĐƯỜNG ĐỒ THỊ (path/line) BẮT BUỘC PHẢI ĐI QUA ĐÚNG CHÍNH XÁC GIAO ĐIỂM (130, 120):
           <path d="M 60 200 L 130 120 L 200 40 L 340 40" stroke="#2563eb" stroke-width="2.5" fill="none"/>
         - Chấm tròn điểm A mốc: <circle cx="130" cy="120" r="4.5" fill="#dc2626"/> và nhãn <text x="130" y="108" text-anchor="middle" font-weight="bold">A(2, 4)</text>.
         - TUYỆT ĐỐI KHÔNG vẽ đường đồ thị lệch khỏi giao điểm nét đứt hoặc không đi qua điểm (2, 4)! Toàn bộ đường nét, nét đứt gióng và điểm đánh dấu phải khớp khít từng pixel!
       * Toàn bộ chữ và số đều thẳng đứng, xuôi mắt nhìn, font-family=\'Times New Roman\', serif", nền trắng.'''

if target in content:
    content = content.replace(target, replacement)
    with open('server.ts', 'w', encoding='utf-8') as f:
        f.write(content)
    print("SUCCESS")
else:
    print("TARGET NOT FOUND")
