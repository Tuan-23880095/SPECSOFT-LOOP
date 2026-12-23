import { phrasePattern } from '../application/needs/language.js';

/**
 * Tri thức nghiệp vụ dựng sẵn cho Demo Mode, mỗi chức năng một khuôn. Không gọi mạng.
 * {actor}: vai trò dùng chức năng. {approver}: vai trò duyệt. {feature}: tên chức năng khách đã chọn.
 *
 * Mỗi quy tắc: [tên, nội dung, ngoại lệ, phản ứng khi vi phạm, [dữ liệu thử, các bước, kết quả mong đợi, loại test]].
 */
const words = (source) => new RegExp(phrasePattern(source).source, 'iu');

// Bảng được nhiều chức năng dùng chung; chức năng nào cần thì khai báo, để mô hình dữ liệu không thiếu bảng được dẫn tới.
const HOC_SINH = { name: 'HocSinh', fields: ['id', 'ma_hoc_sinh (duy nhất)', 'ho_ten', 'ngay_sinh', 'lop_id', 'trang_thai (đang học, bảo lưu, chuyển trường)'], relations: ['một HocSinh có nhiều người giám hộ'] };
const SAN_PHAM = { name: 'SanPham', fields: ['id', 'ma_vach (duy nhất)', 'ten', 'don_vi', 'gia_ban', 'ton_kho (không âm)', 'muc_canh_bao'], relations: ['một SanPham có nhiều PhieuKho'] };
const KHACH_HANG = { name: 'KhachHang', fields: ['id', 'ten', 'so_dien_thoai (duy nhất)'], relations: ['một KhachHang có nhiều giao dịch'] };

const BLUEPRINTS = [
  // Đứng đầu để "Báo cáo lịch hẹn" là báo cáo, không phải đặt lịch.
  {
    match: 'báo cáo|thống kê|bảng điều khiển|dashboard',
    entities: [{ name: 'BaoCao', fields: ['id', 'loai', 'tu_ngay', 'den_ngay', 'nguoi_tao_id', 'tao_luc'], relations: ['BaoCao chỉ đọc từ dữ liệu nghiệp vụ, không sửa'] }],
    rules: [['Số liệu khớp nguồn', 'Tổng trên {feature} phải bằng tổng các bản ghi gốc trong cùng khoảng thời gian, không tính bản ghi đã hủy hoặc còn nháp.', '', 'Hệ thống hiện cảnh báo lệch số liệu và không cho xuất file.', ['3 bản ghi hợp lệ, 1 bản ghi đã hủy trong khoảng ngày', ['Mở {feature} cho khoảng ngày đó', 'So với danh sách bản ghi gốc'], 'Báo cáo tính đúng 3 bản ghi, bản ghi đã hủy không được tính.', 'Chức năng']]],
    useCase: {
      pre: ['{actor} có quyền xem báo cáo.'],
      flow: ['{actor} chọn loại báo cáo và khoảng ngày', 'Hệ thống kiểm tra quyền và khoảng ngày', 'Hệ thống tổng hợp số liệu và hiện bảng cùng biểu đồ', '{actor} xuất file nếu cần'],
      exceptions: ['2a. Ngày bắt đầu sau ngày kết thúc: hệ thống yêu cầu chọn lại.', '3a. Không có dữ liệu: hệ thống nói rõ là không có dữ liệu, không hiện biểu đồ trống.'],
      post: ['Dữ liệu gốc không thay đổi.'],
      ac: ['Given 10.000 bản ghi trong một tháng, When xem báo cáo tháng đó, Then kết quả hiện trong 3 giây và khớp tổng bản ghi gốc.', 'Given khoảng ngày không có dữ liệu, When xem báo cáo, Then hệ thống hiện "Không có dữ liệu trong khoảng này".'],
    },
    apis: ['GET /api/v1/reports?type=&from=&to= — Xem báo cáo', 'GET /api/v1/reports/export?type=&from=&to= — Xuất file'],
    screens: ['{feature}'],
    risk: { title: 'Ra quyết định sai vì hiểu nhầm số liệu báo cáo', category: 'Nghiệp vụ', probability: 2, impact: 2, mitigation: 'Ghi cách tính và thời điểm cập nhật ngay dưới mỗi con số.', contingency: 'Cho mở danh sách bản ghi gốc phía sau con số để đối chiếu.' },
  },
  {
    match: 'quản lý điểm|nhập điểm|bảng điểm',
    uses: 'hồ sơ',
    entities: [
      HOC_SINH,
      { name: 'DiemSo', fields: ['id', 'hoc_sinh_id', 'mon_hoc_id', 'hoc_ky', 'loai_diem', 'gia_tri (0 đến 10)', 'trang_thai (nháp, đã công bố)'], relations: ['nhiều DiemSo thuộc một HocSinh'] },
      { name: 'YeuCauSuaDiem', fields: ['id', 'diem_so_id', 'gia_tri_cu', 'gia_tri_moi', 'ly_do', 'nguoi_duyet_id', 'ket_qua'], relations: ['nhiều YeuCauSuaDiem thuộc một DiemSo'] },
    ],
    rules: [
      ['Thang điểm hợp lệ', 'Điểm nhập vào phải từ 0 đến 10 và chỉ có tối đa một chữ số thập phân.', 'Học sinh được miễn môn thì ghi "Miễn", không ghi 0.', 'Hệ thống không lưu ô sai, tô đỏ ô đó và giữ nguyên các ô hợp lệ.', ['Lần lượt nhập 0; 10; 10,1; -1; 8,25', ['Mở bảng điểm một lớp', 'Nhập từng giá trị cho cùng một ô', 'Bấm Lưu sau mỗi lần nhập'], '0 và 10 được lưu. 10,1; -1 và 8,25 bị từ chối kèm lời giải thích.', 'Giá trị biên']],
      ['Đúng lớp được phân công', 'Giáo viên chỉ xem và nhập điểm cho lớp và môn mình được phân công trong học kỳ hiện tại.', 'Giáo viên dạy thay được cấp quyền có ngày hết hạn.', 'Hệ thống trả lỗi 403 và ghi nhật ký lần truy cập.', ['Giáo viên Toán 10A1 mở địa chỉ bảng điểm Toán 10A2', ['Đăng nhập bằng tài khoản giáo viên Toán 10A1', 'Mở thẳng địa chỉ bảng điểm của 10A2'], 'Trả lỗi 403, không lộ tên hay điểm của học sinh 10A2, nhật ký có một dòng mới.', 'Phân quyền']],
    ],
    useCase: {
      pre: ['{actor} đã đăng nhập và được phân công lớp, môn trong học kỳ.', 'Học kỳ đang mở nhập điểm.'],
      flow: ['{actor} chọn học kỳ, lớp và môn', 'Hệ thống hiện danh sách học sinh cùng điểm đã có', '{actor} nhập điểm theo từng loại', 'Hệ thống kiểm tra thang điểm và tính điểm trung bình', '{actor} xem lại rồi bấm Công bố', 'Hệ thống khóa bảng điểm và ghi nhật ký'],
      exceptions: ['4a. Có ô sai thang điểm: hệ thống tô đỏ ô đó, chưa cho công bố.', '5a. Còn học sinh thiếu điểm bắt buộc: hệ thống liệt kê tên và hỏi lại trước khi công bố.', '6a. Mất kết nối khi lưu: hệ thống giữ bản nháp và cho gửi lại, không tạo điểm trùng.'],
      post: ['Bảng điểm ở trạng thái đã công bố.', 'Nhật ký có người công bố và thời điểm.'],
      ac: ['Given lớp 45 học sinh đã đủ điểm, When giáo viên bấm Công bố, Then cả 45 dòng chuyển sang đã công bố và ô nhập bị khóa.', 'Given còn 2 học sinh thiếu điểm, When bấm Công bố, Then hệ thống nêu đúng 2 tên và chưa công bố.'],
    },
    apis: ['GET /api/v1/classes/{classId}/grades?term=&subject= — Xem bảng điểm lớp', 'PUT /api/v1/grades/{id} — Lưu điểm nháp', 'POST /api/v1/classes/{classId}/grades/publish — Công bố bảng điểm', 'POST /api/v1/grades/{id}/change-requests — Gửi yêu cầu sửa điểm đã công bố'],
    screens: ['Bảng điểm lớp'],
    risk: { title: 'Điểm bị sửa sai hoặc sửa không có căn cứ', category: 'Nghiệp vụ', probability: 2, impact: 3, mitigation: 'Khóa điểm sau công bố, lưu giá trị cũ, giá trị mới, người sửa và lý do.', contingency: 'Khôi phục giá trị cũ từ nhật ký và thông báo cho người bị ảnh hưởng.' },
  },
  {
    match: 'điểm danh|chuyên cần',
    uses: 'hồ sơ|thời khóa biểu',
    entities: [HOC_SINH, { name: 'DiemDanh', fields: ['id', 'hoc_sinh_id', 'tiet_hoc_id', 'ngay', 'trang_thai (có mặt, trễ, vắng phép, vắng không phép)', 'nguoi_ghi_id'], relations: ['duy nhất theo hoc_sinh_id, tiet_hoc_id, ngay'] }],
    rules: [
      ['Một học sinh một lần mỗi tiết', 'Mỗi học sinh chỉ có một bản ghi điểm danh cho một tiết trong một ngày; ghi lại thì cập nhật bản ghi cũ.', '', 'Hệ thống cập nhật bản ghi cũ và giữ giá trị trước đó trong nhật ký.', ['Học sinh An, tiết 1, ghi "vắng" rồi ghi "trễ"', ['Điểm danh An là vắng và lưu', 'Mở lại tiết 1, đổi thành trễ và lưu'], 'Chỉ có một bản ghi của An ở tiết 1, trạng thái là trễ, nhật ký giữ giá trị vắng.', 'Dữ liệu trùng']],
      ['Thời hạn điểm danh', 'Điểm danh được ghi và chỉnh trong vòng 24 giờ kể từ khi tiết học bắt đầu.', 'Quá 24 giờ thì gửi yêu cầu kèm lý do để {approver} xem xét.', 'Hệ thống khóa ô điểm danh và chỉ cách gửi yêu cầu.', ['Mở lại tiết học sau 23 giờ 59 phút và sau 24 giờ 01 phút', ['Đặt giờ hệ thống thử nghiệm theo hai mốc', 'Đổi trạng thái của một học sinh ở mỗi mốc'], 'Mốc đầu lưu được. Mốc sau bị khóa kèm hướng dẫn gửi yêu cầu.', 'Giá trị biên']],
    ],
    useCase: {
      pre: ['{actor} có tiết dạy trong thời khóa biểu của ngày đó.'],
      flow: ['{actor} mở tiết học đang diễn ra', 'Hệ thống hiện danh sách lớp, mặc định là có mặt', '{actor} đánh dấu học sinh trễ hoặc vắng', 'Hệ thống kiểm tra trùng và thời hạn', 'Hệ thống lưu và tính lại số buổi vắng'],
      exceptions: ['1a. Không có tiết nào: hệ thống báo không có tiết và cho xem lịch dạy.', '4a. Quá 24 giờ: hệ thống khóa ô và mở mẫu gửi yêu cầu.'],
      post: ['Mỗi học sinh có đúng một trạng thái cho tiết học.', 'Số buổi vắng được cập nhật.'],
      ac: ['Given lớp 45 học sinh có 2 em vắng, When lưu điểm danh, Then có 43 bản ghi có mặt và 2 bản ghi vắng.', 'Given đã điểm danh tiết 1, When lưu lần nữa, Then tổng số bản ghi của tiết vẫn là 45.'],
    },
    apis: ['GET /api/v1/lessons/{lessonId}/attendance — Danh sách điểm danh của tiết', 'PUT /api/v1/lessons/{lessonId}/attendance — Lưu điểm danh cả lớp'],
    screens: ['Điểm danh theo tiết'],
    risk: { title: 'Điểm danh nhầm người hoặc quên điểm danh', category: 'Nghiệp vụ', probability: 3, impact: 2, mitigation: 'Nhắc giáo viên khi còn 10 phút cuối tiết mà chưa lưu, cho chỉnh trong 24 giờ.', contingency: 'Giáo viên gửi yêu cầu bổ sung, kèm lý do.' },
  },
  {
    match: 'thời khóa biểu',
    entities: [{ name: 'TietHoc', fields: ['id', 'lop_id', 'mon_hoc_id', 'giao_vien_id', 'phong_id', 'thu', 'tiet', 'hieu_luc_tu'], relations: ['duy nhất theo giao_vien_id, thu, tiet, hieu_luc_tu', 'duy nhất theo phong_id, thu, tiet, hieu_luc_tu'] }],
    rules: [
      ['Không trùng lịch', 'Trong cùng một tiết, một giáo viên, một phòng và một lớp chỉ được xếp vào đúng một ô.', 'Tiết ghép lớp phải được đánh dấu là tiết ghép.', 'Hệ thống không lưu và chỉ ra ô đang bị trùng.', ['Xếp cô Lan dạy 10A1 và 10A2 cùng thứ Hai, tiết 2', ['Xếp cô Lan vào 10A1 thứ Hai tiết 2', 'Xếp cô Lan vào 10A2 cùng ô thời gian'], 'Lần thứ hai bị từ chối, thông báo nêu lớp 10A1 đang giữ ô đó.', 'Xung đột']],
    ],
    useCase: {
      pre: ['Danh sách lớp, môn, giáo viên và phòng đã được nhập.'],
      flow: ['{actor} chọn lớp và tuần áp dụng', '{actor} xếp môn, giáo viên và phòng vào từng ô', 'Hệ thống kiểm tra trùng giáo viên, phòng và lớp', '{actor} bấm Ban hành', 'Hệ thống lưu phiên bản mới và báo cho người liên quan'],
      exceptions: ['3a. Có ô trùng: hệ thống tô ô trùng, chưa cho ban hành.', '4a. Tuần áp dụng đã qua: hệ thống yêu cầu chọn tuần khác.'],
      post: ['Thời khóa biểu mới có ngày hiệu lực.', 'Bản cũ vẫn xem lại được.'],
      ac: ['Given không có ô trùng, When ban hành, Then giáo viên thấy lịch mới từ ngày hiệu lực.', 'Given có 1 ô trùng phòng, When ban hành, Then hệ thống từ chối và chỉ đúng ô đó.'],
    },
    apis: ['GET /api/v1/timetables?class=&week= — Xem thời khóa biểu', 'POST /api/v1/timetables/validate — Kiểm tra trùng lịch', 'POST /api/v1/timetables/publish — Ban hành thời khóa biểu'],
    screens: ['Thời khóa biểu'],
    risk: { title: 'Đổi thời khóa biểu mà người liên quan không biết', category: 'Nghiệp vụ', probability: 2, impact: 2, mitigation: 'Gửi thông báo ngay khi ban hành và hiện ngày hiệu lực trên màn hình.', contingency: 'Khôi phục phiên bản trước và gửi thông báo đính chính.' },
  },
  {
    match: 'hồ sơ học sinh',
    entities: [HOC_SINH],
    rules: [
      ['Mã học sinh duy nhất', 'Mỗi học sinh có một mã duy nhất, không dùng lại kể cả khi học sinh đã chuyển trường.', '', 'Hệ thống báo mã đã tồn tại và gợi ý mã kế tiếp.', ['Thêm học sinh mới với mã HS0001 đã cấp cho học sinh chuyển trường', ['Mở mẫu thêm học sinh', 'Nhập mã HS0001 và bấm Lưu'], 'Hệ thống từ chối và gợi ý mã còn trống.', 'Dữ liệu trùng']],
      ['Phạm vi xem dữ liệu cá nhân', 'Người ngoài bộ phận chuyên môn chỉ xem được hồ sơ gắn với tài khoản của mình; phụ huynh chỉ xem được hồ sơ của con mình.', '', 'Hệ thống trả lỗi 403, không cho biết hồ sơ có tồn tại hay không.', ['Tài khoản gắn với học sinh A mở hồ sơ học sinh B', ['Đăng nhập bằng tài khoản gắn với học sinh A', 'Đổi mã trên địa chỉ thành mã học sinh B'], 'Trả lỗi 403 và không hiện bất kỳ thông tin nào của B.', 'Phân quyền']],
    ],
    useCase: {
      pre: ['{actor} có quyền quản lý hồ sơ của lớp hoặc khối.'],
      flow: ['{actor} tìm học sinh theo mã hoặc tên', 'Hệ thống hiện các hồ sơ trong phạm vi được xem', '{actor} cập nhật thông tin', 'Hệ thống kiểm tra mã trùng và trường bắt buộc', 'Hệ thống lưu và ghi nhật ký'],
      exceptions: ['2a. Không tìm thấy: hệ thống gợi ý tạo hồ sơ mới.', '4a. Mã đã tồn tại: hệ thống từ chối và gợi ý mã khác.', '5a. Hồ sơ vừa bị người khác sửa: hệ thống hiện hai bản để chọn, không ghi đè.'],
      post: ['Hồ sơ mới nhất được lưu.', 'Nhật ký giữ giá trị trước khi sửa.'],
      ac: ['Given học sinh chuyển từ 10A1 sang 10A2, When lưu lớp mới, Then hồ sơ hiện lớp 10A2 và nhật ký giữ lớp 10A1.', 'Given hai người cùng mở một hồ sơ, When người thứ hai lưu sau, Then hệ thống cảnh báo và không ghi đè im lặng.', 'Given tìm "Nguyễn An", When có 3 học sinh trùng tên, Then cả 3 hiện kèm lớp và ngày sinh.'],
    },
    apis: ['GET /api/v1/students?query= — Tìm học sinh', 'POST /api/v1/students — Thêm hồ sơ', 'PATCH /api/v1/students/{id} — Cập nhật hồ sơ'],
    screens: ['Hồ sơ học sinh'],
    risk: { title: 'Lộ dữ liệu cá nhân của học sinh', category: 'Bảo mật', probability: 2, impact: 3, mitigation: 'Kiểm tra quyền ở máy chủ cho từng hồ sơ, chỉ trả về trường cần dùng, ghi nhật ký lượt xem.', contingency: 'Khóa tài khoản liên quan, rà nhật ký và thông báo cho nhà trường cùng gia đình.' },
  },
  {
    match: 'bán hàng|thu ngân',
    uses: 'tồn kho|công nợ',
    entities: [
      SAN_PHAM,
      { name: 'HoaDon', fields: ['id', 'so_hoa_don (duy nhất)', 'khach_hang_id (có thể trống)', 'tong_tien', 'da_tra', 'trang_thai (đã bán, đã hủy)', 'thoi_diem'], relations: ['một HoaDon có nhiều DongHoaDon'] },
      { name: 'DongHoaDon', fields: ['id', 'hoa_don_id', 'san_pham_id', 'so_luong', 'don_gia_luc_ban'], relations: ['nhiều DongHoaDon thuộc một HoaDon'] },
    ],
    rules: [
      ['Giá chốt lúc bán', 'Hóa đơn lưu đơn giá tại thời điểm bán; đổi giá sản phẩm về sau không làm đổi hóa đơn cũ.', '', 'Hệ thống dùng giá đã lưu trên hóa đơn khi in lại hoặc làm báo cáo.', ['Bán 2 gói mì giá 5.000 đồng, sau đó đổi giá thành 6.000 đồng', ['Lập hóa đơn 2 gói mì', 'Đổi giá sản phẩm thành 6.000 đồng', 'Mở lại hóa đơn cũ'], 'Hóa đơn cũ vẫn là 10.000 đồng, hóa đơn mới tính theo 6.000 đồng.', 'Chức năng']],
      ['Hủy hóa đơn trong ngày', 'Hóa đơn chỉ được hủy trong ngày bán, phải ghi lý do, và hàng được cộng trả lại kho; hủy chỉ đổi trạng thái, không xóa hóa đơn.', 'Khác ngày thì lập phiếu trả hàng.', 'Hệ thống ẩn nút Hủy và hướng dẫn lập phiếu trả hàng.', ['Hóa đơn 3 chai nước, tồn kho sau bán là 7', ['Hủy hóa đơn trong ngày với lý do nhập nhầm', 'Xem lại tồn kho'], 'Hóa đơn ở trạng thái đã hủy, tồn kho trở lại 10, doanh thu ngày giảm tương ứng.', 'Chức năng']],
    ],
    useCase: {
      pre: ['{actor} đã đăng nhập.', 'Sản phẩm đã có giá bán.'],
      flow: ['{actor} quét mã hoặc tìm sản phẩm', 'Hệ thống thêm vào hóa đơn và tính tổng tiền', '{actor} nhập số tiền khách đưa', 'Hệ thống tính tiền thừa hoặc phần còn thiếu', '{actor} xác nhận thanh toán', 'Hệ thống lưu hóa đơn, trừ kho trong cùng một giao dịch và in phiếu'],
      exceptions: ['1a. Không đủ hàng: hệ thống báo số còn lại và không cho vượt.', '4a. Khách đưa thiếu: chỉ cho lưu khi chọn khách để ghi nợ, nếu không thì yêu cầu trả đủ.', '6a. Lưu hỏng giữa chừng: hệ thống hoàn tác cả hóa đơn lẫn trừ kho.'],
      post: ['Hóa đơn có số duy nhất.', 'Tồn kho giảm đúng số lượng đã bán.'],
      ac: ['Given hóa đơn 37.000 đồng, When khách đưa 50.000 đồng, Then hệ thống báo tiền thừa 13.000 đồng.', 'Given lưu hóa đơn bị lỗi giữa chừng, When mở lại, Then không có hóa đơn dở dang và tồn kho không đổi.'],
    },
    apis: ['POST /api/v1/invoices — Lập hóa đơn và trừ kho', 'GET /api/v1/invoices/{id} — Xem hoặc in lại hóa đơn', 'POST /api/v1/invoices/{id}/cancel — Hủy hóa đơn trong ngày'],
    screens: ['Bán hàng', 'Danh sách hóa đơn'],
    risk: { title: 'Mất mạng hoặc mất điện khi đang bán', category: 'Kỹ thuật', probability: 3, impact: 2, mitigation: 'Giữ hóa đơn đang lập trên máy và gửi lại bằng mã chống trùng khi có mạng.', contingency: 'Ghi tay theo mẫu có sẵn rồi nhập bù cuối ngày.' },
  },
  {
    match: 'tồn kho|kho hàng|quản lý kho',
    entities: [
      SAN_PHAM,
      { name: 'PhieuKho', fields: ['id', 'san_pham_id', 'loai (nhập, bán, trả, kiểm kê)', 'so_luong', 'ly_do', 'thoi_diem'], relations: ['tổng PhieuKho bằng ton_kho của SanPham'] },
    ],
    rules: [
      ['Tồn kho không âm', 'Số lượng xuất không được lớn hơn số còn trong kho, kể cả khi hai người cùng bán một lúc.', '', 'Hệ thống từ chối lần xuất sau và báo số còn lại.', ['Còn 1 sản phẩm, hai máy cùng bán 1 sản phẩm', ['Mở hai phiên bán cùng sản phẩm', 'Xác nhận gần như cùng lúc'], 'Đúng một hóa đơn thành công, hóa đơn kia báo hết hàng, tồn kho bằng 0.', 'Đồng thời']],
      ['Kiểm kê có lý do', 'Mọi chênh lệch khi kiểm kê phải tạo phiếu điều chỉnh có lý do, không sửa thẳng số tồn.', '', 'Hệ thống không lưu phiếu thiếu lý do.', ['Tồn trên máy 20, đếm thật 18, để trống lý do', ['Mở phiếu kiểm kê', 'Nhập 18 và bấm Lưu', 'Nhập lý do hàng hỏng và lưu lại'], 'Lần đầu bị từ chối. Lần sau tồn kho là 18 và có phiếu điều chỉnh trừ 2.', 'Ngoại lệ']],
    ],
    useCase: {
      pre: ['Sản phẩm đã có trong danh mục.'],
      flow: ['{actor} chọn nhập hàng hoặc kiểm kê', '{actor} nhập sản phẩm và số lượng', 'Hệ thống so với số đang có và hiện chênh lệch', '{actor} ghi lý do và xác nhận', 'Hệ thống tạo phiếu kho và cập nhật số tồn'],
      exceptions: ['2a. Mã vạch lạ: hệ thống mời tạo sản phẩm mới.', '3a. Số lượng âm hoặc không phải số: hệ thống từ chối.', '4a. Thiếu lý do khi có chênh lệch: hệ thống chưa cho lưu.'],
      post: ['Số tồn bằng tổng các phiếu kho.', 'Sản phẩm dưới mức cảnh báo được đánh dấu.'],
      ac: ['Given tồn 5 và nhập thêm 10, When lưu phiếu, Then tồn là 15 và có một phiếu nhập.', 'Given tồn 5 và mức cảnh báo 5, When bán 1, Then sản phẩm xuất hiện trong danh sách sắp hết.'],
    },
    apis: ['GET /api/v1/products?query=&lowStock= — Tra cứu sản phẩm và số tồn', 'POST /api/v1/stock-entries — Tạo phiếu nhập hoặc kiểm kê'],
    screens: ['Tồn kho và phiếu kho'],
    risk: { title: 'Số tồn trên máy lệch với hàng thật', category: 'Nghiệp vụ', probability: 3, impact: 2, mitigation: 'Trừ kho cùng giao dịch với hóa đơn, kiểm kê định kỳ theo nhóm hàng.', contingency: 'Lập phiếu điều chỉnh có lý do và rà các phiếu gần nhất.' },
  },
  {
    match: 'công nợ|ghi nợ|khách nợ|sổ nợ',
    entities: [
      { name: 'KhachHang', fields: ['id', 'ten', 'so_dien_thoai', 'han_muc_no', 'du_no'], relations: ['một KhachHang có nhiều ButToanNo'] },
      { name: 'ButToanNo', fields: ['id', 'khach_hang_id', 'hoa_don_id (có thể trống)', 'loai (ghi nợ, trả nợ, điều chỉnh)', 'so_tien', 'thoi_diem', 'nguoi_ghi_id'], relations: ['tổng ButToanNo bằng du_no của KhachHang'] },
    ],
    rules: [
      ['Hạn mức nợ', 'Tổng dư nợ của một khách, tính cả hóa đơn đang lập, không được vượt hạn mức đã đặt cho khách đó.', 'Người giữ quyền quản trị nâng hạn mức trước rồi mới ghi nợ tiếp.', 'Hệ thống chặn ghi nợ và nêu số tiền còn được nợ.', ['Hạn mức 500.000 đồng, đang nợ 450.000 đồng; ghi nợ 50.000 rồi ghi nợ thêm 1.000', ['Lập hóa đơn ghi nợ 50.000 đồng', 'Lập tiếp hóa đơn ghi nợ 1.000 đồng'], 'Hóa đơn đầu được lưu, dư nợ đúng 500.000 đồng. Hóa đơn sau bị chặn.', 'Giá trị biên']],
      ['Trả nợ không vượt dư nợ', 'Số tiền trả nợ phải lớn hơn 0 và không lớn hơn dư nợ hiện tại; mỗi lần trả là một bút toán riêng.', '', 'Hệ thống từ chối và hiện dư nợ hiện tại.', ['Dư nợ 200.000 đồng; trả 0; trả 250.000; trả 200.000', ['Mở khách hàng, chọn Trả nợ', 'Nhập lần lượt ba số tiền'], 'Hai lần đầu bị từ chối, lần cuối đưa dư nợ về 0 và có một bút toán trả nợ.', 'Giá trị biên']],
    ],
    useCase: {
      pre: ['Khách hàng đã có tên, số điện thoại và hạn mức nợ.'],
      flow: ['{actor} tìm khách theo tên hoặc số điện thoại', 'Hệ thống hiện dư nợ, hạn mức và các lần nợ gần nhất', '{actor} chọn ghi nợ hoặc trả nợ và nhập số tiền', 'Hệ thống kiểm tra hạn mức hoặc dư nợ', 'Hệ thống thêm bút toán và cập nhật dư nợ trong cùng một giao dịch'],
      exceptions: ['1a. Hai khách trùng tên: hệ thống hiện số điện thoại để chọn đúng người.', '4a. Vượt hạn mức: hệ thống chặn và nêu số còn được nợ.', '4b. Trả nhiều hơn dư nợ: hệ thống từ chối.'],
      post: ['Dư nợ bằng tổng các bút toán.', 'Bút toán ghi rõ người thực hiện và thời điểm.'],
      ac: ['Given dư nợ 200.000 đồng, When khách trả 80.000 đồng, Then dư nợ còn 120.000 đồng và có thêm một bút toán.', 'Given khách vượt hạn mức, When ghi nợ, Then không có hóa đơn hay bút toán nào được tạo.'],
    },
    apis: ['GET /api/v1/customers/{id}/debt — Xem dư nợ và lịch sử', 'POST /api/v1/customers/{id}/payments — Ghi một lần trả nợ'],
    screens: ['Khách hàng và sổ nợ'],
    risk: { title: 'Khách không nhận khoản nợ hoặc nợ khó đòi', category: 'Nghiệp vụ', probability: 2, impact: 3, mitigation: 'Đặt hạn mức cho từng khách, in phiếu nợ có chi tiết món hàng, nhắc khi nợ quá 30 ngày.', contingency: 'Đối chiếu từng bút toán với hóa đơn, tạm ngừng cho nợ thêm.' },
  },
  {
    match: 'đặt hàng|đơn hàng',
    uses: 'tồn kho',
    entities: [SAN_PHAM, KHACH_HANG, { name: 'DonHang', fields: ['id', 'ma_don (duy nhất)', 'khach_hang_id', 'dia_chi_giao', 'tong_tien', 'trang_thai (mới, đã xác nhận, đang giao, hoàn tất, đã hủy)'], relations: ['một DonHang có nhiều dòng hàng'] }],
    rules: [
      ['Trình tự trạng thái đơn', 'Đơn chỉ đi theo thứ tự mới, đã xác nhận, đang giao, hoàn tất; không được nhảy cóc hoặc quay ngược.', 'Đơn có thể chuyển sang đã hủy khi chưa giao.', 'Hệ thống từ chối và giữ trạng thái hiện tại.', ['Đơn đang ở trạng thái mới', ['Gửi yêu cầu chuyển thẳng sang hoàn tất', 'Chuyển sang đã xác nhận'], 'Lần đầu bị từ chối, lần sau thành công.', 'Chuyển trạng thái']],
      ['Khách hủy trước khi giao', 'Khách chỉ tự hủy được đơn khi đơn chưa chuyển sang đang giao.', 'Đơn đang giao thì phải liên hệ nhân viên.', 'Hệ thống ẩn nút Hủy và hiện cách liên hệ.', ['Một đơn đã xác nhận và một đơn đang giao', ['Khách bấm hủy đơn đã xác nhận', 'Khách gửi yêu cầu hủy đơn đang giao'], 'Đơn đầu được hủy và hàng trả lại kho. Đơn sau bị từ chối.', 'Chuyển trạng thái']],
    ],
    useCase: {
      pre: ['Khách đã có tài khoản hoặc số điện thoại xác thực.'],
      flow: ['{actor} chọn sản phẩm và số lượng', 'Hệ thống kiểm tra còn hàng và tính tổng tiền', '{actor} nhập nơi nhận và cách thanh toán', 'Hệ thống giữ hàng và tạo đơn ở trạng thái mới', 'Hệ thống gửi mã đơn để theo dõi'],
      exceptions: ['2a. Hết hàng khi đang đặt: hệ thống báo và cho đổi số lượng.', '3a. Thanh toán không thành công: đơn không được tạo, hàng không bị giữ.', '4a. Bấm đặt hai lần: hệ thống chỉ tạo một đơn.'],
      post: ['Đơn có mã duy nhất và lịch sử trạng thái.'],
      ac: ['Given giỏ có 2 sản phẩm còn hàng, When đặt hàng, Then khách nhận mã đơn trong 5 giây.', 'Given bấm Đặt hàng hai lần liên tiếp, When xử lý xong, Then chỉ có một đơn.'],
    },
    apis: ['POST /api/v1/orders — Tạo đơn hàng', 'GET /api/v1/orders/{code} — Theo dõi đơn', 'POST /api/v1/orders/{code}/status — Chuyển trạng thái đơn'],
    screens: ['Đặt hàng', 'Theo dõi đơn hàng'],
    risk: { title: 'Bán quá số hàng đang có khi nhiều đơn vào cùng lúc', category: 'Kỹ thuật', probability: 2, impact: 3, mitigation: 'Giữ hàng trong giao dịch cơ sở dữ liệu khi tạo đơn, tự nhả sau 15 phút nếu chưa thanh toán.', contingency: 'Liên hệ khách đổi hàng hoặc hoàn tiền trong ngày.' },
  },
  {
    match: 'đặt lịch|đặt phòng|lịch hẹn|đặt chỗ',
    uses: 'lịch làm việc',
    entities: [KHACH_HANG, { name: 'LichHen', fields: ['id', 'khach_hang_id', 'nguoi_phuc_vu_id', 'bat_dau', 'ket_thuc', 'trang_thai (giữ chỗ, xác nhận, đã đến, vắng, đã hủy)'], relations: ['không trùng khoảng thời gian trên cùng nguoi_phuc_vu_id'] }],
    rules: [
      ['Một khung giờ một khách', 'Mỗi khung giờ của một người phục vụ chỉ nhận một lịch hẹn; ai xác nhận trước thì được giữ.', '', 'Hệ thống báo khung giờ vừa có người đặt và gợi ý ba khung gần nhất.', ['Hai khách cùng chọn 9 giờ sáng thứ Hai của một người phục vụ', ['Mở hai trình duyệt cùng khung giờ', 'Bấm xác nhận gần như cùng lúc'], 'Đúng một lịch được tạo, khách còn lại thấy ba gợi ý khác.', 'Đồng thời']],
      ['Hạn hủy hẹn', 'Khách được tự hủy hoặc đổi lịch trước giờ hẹn ít nhất 2 giờ.', 'Trường hợp khẩn cấp do nhân viên hủy giúp và ghi lý do.', 'Hệ thống ẩn nút Hủy và hiện số điện thoại liên hệ.', ['Lịch lúc 10 giờ; thử hủy lúc 7 giờ 59 và lúc 8 giờ 01', ['Đặt giờ hệ thống thử nghiệm theo hai mốc', 'Bấm Hủy ở mỗi mốc'], 'Mốc đầu hủy được, mốc sau bị từ chối.', 'Giá trị biên']],
    ],
    useCase: {
      pre: ['Lịch làm việc của người phục vụ đã được mở.'],
      flow: ['{actor} chọn dịch vụ và ngày', 'Hệ thống hiện các khung giờ còn trống', '{actor} chọn khung giờ và xác nhận thông tin', 'Hệ thống kiểm tra trùng rồi tạo lịch hẹn', 'Hệ thống gửi xác nhận và hẹn giờ nhắc'],
      exceptions: ['2a. Hết khung trống: hệ thống gợi ý ngày gần nhất.', '4a. Khung giờ vừa bị đặt: hệ thống gợi ý ba khung khác.', '5a. Gửi xác nhận hỏng: lịch vẫn giữ, hệ thống gửi lại tối đa 3 lần.'],
      post: ['Khung giờ không còn hiện là trống.', 'Lịch hẹn có một lời nhắc đang chờ.'],
      ac: ['Given 9 giờ còn trống, When khách xác nhận, Then khung 9 giờ biến mất khỏi danh sách trống.', 'Given khách hủy trước 2 giờ, When hủy xong, Then khung giờ trống trở lại.'],
    },
    apis: ['GET /api/v1/slots?service=&date= — Xem khung giờ trống', 'POST /api/v1/appointments — Tạo lịch hẹn', 'POST /api/v1/appointments/{id}/cancel — Hủy lịch hẹn'],
    screens: ['Chọn khung giờ', 'Lịch hẹn của tôi'],
    risk: { title: 'Khách đặt rồi không đến', category: 'Nghiệp vụ', probability: 3, impact: 2, mitigation: 'Nhắc trước 24 giờ và 2 giờ, cho hủy dễ dàng để nhả khung giờ.', contingency: 'Mời khách trong danh sách chờ, đánh dấu số lần vắng.' },
  },
  {
    match: 'lịch làm việc|lịch trực|ca làm',
    entities: [{ name: 'CaLamViec', fields: ['id', 'nguoi_phuc_vu_id', 'ngay', 'bat_dau', 'ket_thuc', 'trang_thai (mở, đóng)'], relations: ['một CaLamViec sinh ra nhiều khung giờ'] }],
    rules: [['Đóng ca khi đã có hẹn', 'Ca đã có lịch hẹn chỉ được đóng sau khi mọi lịch hẹn trong ca đã được chuyển hoặc hủy.', '', 'Hệ thống liệt kê các lịch hẹn còn lại và chưa đóng ca.', ['Ca sáng thứ Hai có 2 lịch hẹn', ['Bấm Đóng ca', 'Chuyển 2 lịch hẹn sang chiều', 'Bấm Đóng ca lần nữa'], 'Lần đầu bị từ chối và nêu 2 lịch hẹn. Lần sau thành công.', 'Ngoại lệ']]],
    useCase: {
      pre: ['Danh sách người phục vụ đã được nhập.'],
      flow: ['{actor} chọn người phục vụ và tuần', '{actor} mở hoặc đóng từng ca', 'Hệ thống kiểm tra trùng ca và lịch hẹn đang có', 'Hệ thống lưu và sinh khung giờ trống'],
      exceptions: ['3a. Hai ca trùng giờ: hệ thống từ chối ca sau.', '3b. Ca có lịch hẹn: hệ thống yêu cầu chuyển lịch trước.'],
      post: ['Khung giờ trống khớp với các ca đang mở.'],
      ac: ['Given ca 8 giờ đến 12 giờ và mỗi hẹn 30 phút, When mở ca, Then có 8 khung giờ trống.'],
    },
    apis: ['GET /api/v1/shifts?week= — Xem ca làm việc', 'PUT /api/v1/shifts/{id} — Mở hoặc đóng ca'],
    screens: ['Lịch làm việc'],
    risk: { title: 'Người phục vụ nghỉ đột xuất', category: 'Vận hành', probability: 2, impact: 2, mitigation: 'Có thao tác chuyển hàng loạt lịch hẹn sang người khác hoặc ngày khác.', contingency: 'Gửi thông báo cho mọi khách bị ảnh hưởng trong 15 phút.' },
  },
  {
    match: 'nạp tài liệu|tài liệu nguồn',
    entities: [{ name: 'TaiLieu', fields: ['id', 'ten_file', 'ma_bam (duy nhất)', 'so_trang', 'trang_thai (chờ, đã đọc, lỗi)', 'nguoi_nap_id'], relations: ['một TaiLieu có nhiều DoanTrich'] }],
    rules: [['Tài liệu hợp lệ', 'Chỉ nhận file PDF hoặc văn bản có chữ đọc được, tối đa 20 MB, không trùng nội dung với tài liệu đã nạp.', '', 'Hệ thống từ chối file và nêu đúng lý do.', ['PDF 20 MB; PDF 20,1 MB; PDF chỉ có ảnh; file nạp lần hai', ['Nạp lần lượt bốn file'], 'Chỉ file đầu được nhận, ba file còn lại bị từ chối với ba lý do khác nhau.', 'Giá trị biên']]],
    useCase: {
      pre: ['{actor} có quyền dùng tài liệu.'],
      flow: ['{actor} chọn một hoặc nhiều file', 'Hệ thống kiểm tra loại, dung lượng và trùng lặp', 'Hệ thống đọc chữ và chia thành đoạn có số trang', 'Hệ thống báo số đoạn đọc được'],
      exceptions: ['2a. File không hợp lệ: hệ thống bỏ file đó và tiếp tục file khác.', '3a. Không đọc được chữ: hệ thống đánh dấu lỗi và cho nạp lại.'],
      post: ['Mỗi đoạn giữ được số trang gốc.'],
      ac: ['Given 3 file hợp lệ và 1 file hỏng, When nạp, Then 3 file sẵn sàng và 1 file báo lỗi rõ ràng.'],
    },
    apis: ['POST /api/v1/documents — Nạp tài liệu', 'GET /api/v1/documents/{id} — Xem trạng thái đọc'],
    screens: ['Kho tài liệu'],
    risk: { title: 'Dùng tài liệu không được phép', category: 'Pháp lý', probability: 2, impact: 3, mitigation: 'Yêu cầu xác nhận quyền sử dụng khi nạp và ghi nguồn cho từng tài liệu.', contingency: 'Gỡ tài liệu cùng các kết quả dẫn từ tài liệu đó.' },
  },
  {
    match: 'trích xuất',
    uses: 'nạp tài liệu|tài liệu nguồn',
    entities: [{ name: 'KetQuaTrichXuat', fields: ['id', 'tai_lieu_id', 'truong_thong_tin', 'gia_tri', 'doan_trich', 'trang', 'trang_thai (chờ kiểm, đạt, sai)'], relations: ['mỗi KetQuaTrichXuat dẫn về một TaiLieu'] }],
    rules: [['Kết quả phải có trích dẫn', 'Mỗi giá trị AI đưa ra phải kèm đoạn trích có thật trong tài liệu và số trang.', 'Không tìm thấy thì ghi "không có trong tài liệu".', 'Hệ thống loại giá trị không khớp nguyên văn và đánh dấu là thiếu bằng chứng.', ['AI giả trả về một trích dẫn không có trong tài liệu', ['Chạy trích xuất với AI giả', 'Xem danh sách kết quả'], 'Giá trị đó bị loại và trường thông tin ghi là thiếu bằng chứng.', 'Ngoại lệ']]],
    useCase: {
      pre: ['Tài liệu đã được đọc xong.'],
      flow: ['{actor} chọn tài liệu và các trường cần lấy', 'Hệ thống gửi từng đoạn cho AI theo khuôn cố định', 'Hệ thống đối chiếu trích dẫn với nguyên văn', 'Hệ thống lưu kết quả ở trạng thái chờ kiểm'],
      exceptions: ['2a. AI không trả lời: hệ thống thử lại một lần rồi báo lỗi, không mất phần đã xong.', '3a. Trích dẫn không khớp: hệ thống loại kết quả đó.'],
      post: ['Mọi kết quả được lưu đều có trích dẫn và số trang.'],
      ac: ['Given tài liệu 12 trang có nêu cỡ mẫu 120, When trích xuất cỡ mẫu, Then kết quả là 120 kèm đoạn trích và số trang.', 'Given tài liệu không nhắc tới cỡ mẫu, When trích xuất cỡ mẫu, Then kết quả là "không có trong tài liệu".'],
    },
    apis: ['POST /api/v1/extractions — Chạy trích xuất', 'GET /api/v1/extractions/{id} — Xem tiến độ và kết quả'],
    screens: ['Trích xuất'],
    risk: { title: 'AI đưa ra thông tin không có trong tài liệu', category: 'Kỹ thuật', probability: 3, impact: 3, mitigation: 'Bắt buộc có trích dẫn, đối chiếu nguyên văn bằng mã trước khi hiện kết quả.', contingency: 'Đánh dấu kết quả sai và chạy lại với tài liệu đó.' },
  },
  {
    match: 'kiểm chứng',
    uses: 'trích xuất',
    entities: [{ name: 'LuotKiem', fields: ['id', 'ket_qua_id', 'nguoi_kiem_id', 'ket_luan (đạt, sai)', 'ghi_chu', 'thoi_diem'], relations: ['nhiều LuotKiem thuộc một KetQuaTrichXuat'] }],
    rules: [['Chỉ xuất kết quả đã kiểm', 'Báo cáo chỉ gồm kết quả đã được người kiểm chứng xác nhận là đạt.', 'Bản nháp được xuất kèm chữ "Chưa kiểm chứng".', 'Hệ thống bỏ kết quả chưa kiểm khỏi báo cáo và nêu số lượng bị bỏ.', ['10 kết quả: 7 đạt, 1 sai, 2 chờ kiểm', ['Xuất báo cáo chính thức'], 'Báo cáo có đúng 7 kết quả và nêu 3 kết quả không được đưa vào.', 'Chức năng']]],
    useCase: {
      pre: ['Có kết quả ở trạng thái chờ kiểm.'],
      flow: ['{actor} mở một kết quả', 'Hệ thống hiện giá trị cạnh đoạn trích gốc', '{actor} chọn đạt hoặc sai và ghi chú', 'Hệ thống lưu lượt kiểm và mở kết quả kế tiếp'],
      exceptions: ['3a. Chọn sai mà không ghi chú: hệ thống yêu cầu nêu lý do.'],
      post: ['Kết quả có người kiểm và thời điểm kiểm.'],
      ac: ['Given kết quả khớp với đoạn trích, When chọn đạt, Then kết quả được ghi người kiểm và chuyển sang mục kế tiếp.', 'Given kết quả bị đánh dấu sai, When xuất báo cáo, Then kết quả đó không xuất hiện.'],
    },
    apis: ['GET /api/v1/reviews/queue — Danh sách chờ kiểm', 'POST /api/v1/reviews — Lưu kết luận kiểm chứng'],
    screens: ['Kiểm chứng cạnh bản gốc'],
    risk: { title: 'Người kiểm chấp nhận kết quả mà không đọc bản gốc', category: 'Nghiệp vụ', probability: 2, impact: 3, mitigation: 'Luôn hiện đoạn trích cạnh giá trị, cài sẵn vài kết quả sai để đo độ kỹ.', contingency: 'Kiểm lại ngẫu nhiên 10% kết quả của người đó.' },
  },
  {
    match: 'thông báo|nhắc lịch|nhắc hẹn',
    entities: [{ name: 'ThongBao', fields: ['id', 'nguoi_nhan_id', 'loai', 'noi_dung', 'trang_thai (chờ gửi, đã gửi, lỗi)', 'so_lan_thu', 'khoa_chong_trung (duy nhất)'], relations: ['nhiều ThongBao thuộc một NguoiDung'] }],
    rules: [['Gửi đúng một lần, đúng người', 'Mỗi sự kiện chỉ tạo một thông báo cho mỗi người nhận có liên quan; gửi hỏng thì thử lại tối đa 3 lần.', '', 'Hệ thống bỏ thông báo trùng và chuyển thông báo hỏng sang danh sách cần xử lý.', ['Cổng gửi tin giả báo lỗi 2 lần rồi thành công, cùng sự kiện được phát 2 lần', ['Phát sự kiện hai lần', 'Chờ hệ thống thử lại'], 'Người nhận có đúng một thông báo, số lần thử là 3.', 'Ngoại lệ']]],
    useCase: {
      pre: ['Người nhận đã có kênh liên hệ và đồng ý nhận tin.'],
      flow: ['{actor} chọn nhóm người nhận và nội dung, hoặc hệ thống tạo từ sự kiện', 'Hệ thống lọc đúng người có liên quan', 'Hệ thống đưa vào hàng chờ và gửi', 'Hệ thống ghi trạng thái từng người nhận'],
      exceptions: ['2a. Không còn ai trong nhóm nhận: hệ thống báo và không gửi.', '3a. Gửi hỏng: hệ thống thử lại tối đa 3 lần rồi đưa vào danh sách lỗi.'],
      post: ['Mỗi người nhận có trạng thái đã gửi hoặc lỗi.'],
      ac: ['Given 40 người nhận và 1 số sai, When gửi, Then 39 người ở trạng thái đã gửi và 1 người ở trạng thái lỗi.'],
    },
    apis: ['POST /api/v1/notifications — Tạo thông báo', 'GET /api/v1/notifications?status= — Theo dõi trạng thái gửi'],
    screens: ['{feature}'],
    risk: { title: 'Gửi nhầm người hoặc gửi trùng nhiều lần', category: 'Vận hành', probability: 2, impact: 2, mitigation: 'Dùng khóa chống trùng, hiện số người nhận để xác nhận trước khi gửi hàng loạt.', contingency: 'Dừng hàng chờ và gửi tin đính chính cho đúng nhóm đã nhận.' },
  },
  {
    match: 'đăng nhập|phân quyền|tài khoản',
    entities: [],
    rules: [
      ['Khóa tạm khi đăng nhập sai', 'Sai mật khẩu 5 lần liên tiếp trong 15 phút thì tài khoản bị khóa 15 phút.', 'Người giữ quyền quản trị mở khóa sớm và có ghi nhật ký.', 'Hệ thống báo đã khóa tạm, không nói tên đăng nhập có tồn tại hay không.', ['Một tài khoản đúng, nhập sai 5 lần rồi nhập đúng', ['Nhập sai mật khẩu 5 lần', 'Nhập đúng mật khẩu ngay sau đó', 'Chờ 15 phút rồi nhập đúng'], 'Lần nhập đúng ngay sau đó vẫn bị chặn; sau 15 phút đăng nhập được.', 'Giá trị biên']],
      ['Luôn còn một quản trị', 'Hệ thống phải luôn có ít nhất một tài khoản quản trị đang hoạt động.', '', 'Hệ thống từ chối thu hồi quyền của quản trị cuối cùng.', ['Chỉ còn một tài khoản quản trị', ['Đăng nhập bằng tài khoản đó', 'Tự gỡ quyền quản trị của mình'], 'Hệ thống từ chối và nêu lý do.', 'Ngoại lệ']],
    ],
    useCase: {
      pre: ['Có ít nhất một tài khoản quản trị.'],
      flow: ['{actor} đăng nhập', 'Hệ thống kiểm tra mật khẩu và mở phiên', '{actor} chọn tài khoản cần cấp quyền', '{actor} gán hoặc thu hồi vai trò', 'Hệ thống kiểm tra còn quản trị rồi lưu và ghi nhật ký'],
      exceptions: ['2a. Sai mật khẩu 5 lần: hệ thống khóa tạm 15 phút.', '5a. Thu hồi quản trị cuối cùng: hệ thống từ chối.'],
      post: ['Quyền mới có hiệu lực ngay ở yêu cầu kế tiếp.'],
      ac: ['Given nhân viên bị thu hồi quyền khi đang mở trang, When gửi yêu cầu kế tiếp, Then nhận lỗi 403.'],
    },
    apis: ['GET /api/v1/accounts — Danh sách tài khoản', 'PUT /api/v1/accounts/{id}/roles — Gán vai trò'],
    screens: ['Tài khoản và phân quyền'],
    risk: { title: 'Tài khoản bị dùng chung hoặc bị đoán mật khẩu', category: 'Bảo mật', probability: 3, impact: 3, mitigation: 'Khóa tạm khi sai nhiều lần, mỗi người một tài khoản, mật khẩu được băm trước khi lưu.', contingency: 'Thu hồi mọi phiên của tài khoản và bắt đổi mật khẩu.' },
  },
  {
    match: 'quy trình|phê duyệt|nghiệp vụ',
    entities: [{ name: 'HoSoXuLy', fields: ['id', 'ma_ho_so (duy nhất)', 'nguoi_tao_id', 'nguoi_xu_ly_id', 'trang_thai (nháp, chờ duyệt, đã duyệt, trả lại)', 'han_xu_ly'], relations: ['một HoSoXuLy có nhiều bước xử lý'] }],
    rules: [
      ['Không tự duyệt', 'Người tạo hồ sơ không được duyệt chính hồ sơ của mình.', '', 'Hệ thống từ chối và chuyển hồ sơ cho người duyệt khác.', ['Một người vừa có quyền tạo vừa có quyền duyệt', ['Tạo và gửi một hồ sơ', 'Mở hồ sơ đó và bấm Duyệt'], 'Hệ thống từ chối, hồ sơ vẫn ở trạng thái chờ duyệt.', 'Phân quyền']],
      ['Trình tự xử lý', 'Hồ sơ chỉ đi từ nháp sang chờ duyệt, rồi đã duyệt hoặc trả lại; trả lại phải kèm lý do.', '', 'Hệ thống từ chối bước nhảy cóc hoặc thiếu lý do.', ['Hồ sơ nháp và hồ sơ chờ duyệt', ['Gửi yêu cầu duyệt thẳng hồ sơ nháp', 'Trả lại hồ sơ chờ duyệt mà không ghi lý do'], 'Cả hai yêu cầu bị từ chối, trạng thái không đổi.', 'Chuyển trạng thái']],
    ],
    useCase: {
      pre: ['Danh mục dùng trong hồ sơ đã được nhập.'],
      flow: ['{actor} tạo hồ sơ và nhập thông tin', 'Hệ thống kiểm tra trường bắt buộc và lưu nháp', '{actor} gửi hồ sơ', 'Hệ thống chuyển sang chờ duyệt và báo cho người duyệt', 'Người duyệt đồng ý hoặc trả lại kèm lý do', 'Hệ thống cập nhật trạng thái và ghi nhật ký'],
      exceptions: ['2a. Thiếu trường bắt buộc: hệ thống chỉ ra từng trường.', '5a. Người duyệt cũng là người tạo: hệ thống từ chối.', '5b. Quá hạn xử lý: hệ thống nhắc và đánh dấu trễ hạn.'],
      post: ['Hồ sơ có trạng thái cuối và lịch sử từng bước.'],
      ac: ['Given hồ sơ đủ thông tin do người khác tạo, When người duyệt đồng ý, Then hồ sơ chuyển sang đã duyệt và người tạo nhận thông báo.', 'Given hồ sơ chờ duyệt, When bị trả lại, Then người tạo thấy lý do và sửa được hồ sơ.'],
    },
    apis: ['POST /api/v1/requests — Tạo hồ sơ', 'POST /api/v1/requests/{id}/submit — Gửi duyệt', 'POST /api/v1/requests/{id}/decision — Duyệt hoặc trả lại'],
    screens: ['Danh sách hồ sơ', 'Chi tiết và lịch sử xử lý'],
    risk: { title: 'Hồ sơ bị ứ lại vì người duyệt vắng mặt', category: 'Vận hành', probability: 3, impact: 2, mitigation: 'Đặt hạn xử lý, tự nhắc và cho ủy quyền có thời hạn.', contingency: 'Quản trị chuyển hồ sơ cho người duyệt thay.' },
  },
  {
    match: 'tự phục vụ|cổng người dùng|cổng khách',
    entities: [{ name: 'YeuCauHoTro', fields: ['id', 'nguoi_gui_id', 'noi_dung', 'trang_thai (mới, đang xử lý, đã xong)', 'tao_luc'], relations: ['nhiều YeuCauHoTro thuộc một NguoiDung'] }],
    rules: [['Chỉ thấy dữ liệu của mình', 'Người dùng cổng chỉ xem và thao tác trên bản ghi do chính mình tạo hoặc được gán cho mình.', '', 'Hệ thống trả lỗi 403 và ghi nhật ký.', ['Hai tài khoản A và B, mỗi người một yêu cầu', ['Đăng nhập A', 'Mở địa chỉ yêu cầu của B'], 'Trả lỗi 403 và không hiện nội dung của B.', 'Phân quyền']]],
    useCase: {
      pre: ['{actor} đã xác thực email hoặc số điện thoại.'],
      flow: ['{actor} mở cổng và xem các yêu cầu của mình', '{actor} tạo yêu cầu mới', 'Hệ thống kiểm tra nội dung và cấp mã theo dõi', '{actor} theo dõi trạng thái đến khi hoàn tất'],
      exceptions: ['3a. Nội dung trống hoặc file quá 10 MB: hệ thống nêu lý do và giữ phần đã nhập.'],
      post: ['Yêu cầu có mã theo dõi duy nhất.'],
      ac: ['Given yêu cầu hợp lệ, When gửi, Then người dùng nhận mã theo dõi và thấy trạng thái mới.'],
    },
    apis: ['GET /api/v1/portal/requests — Yêu cầu của tôi', 'POST /api/v1/portal/requests — Gửi yêu cầu'],
    screens: ['Cổng người dùng'],
    risk: { title: 'Cổng mở ra bên ngoài bị dò quét hoặc gửi rác', category: 'Bảo mật', probability: 3, impact: 2, mitigation: 'Giới hạn số yêu cầu theo tài khoản và địa chỉ mạng, kiểm tra quyền ở máy chủ.', contingency: 'Tạm khóa nguồn gửi và xem lại nhật ký.' },
  },
];

/** Dùng cho danh mục, nhập liệu và mọi chức năng khách tự đặt tên. */
const FALLBACK = {
  entities: [{ name: '{entity}', fields: ['id', 'ma (duy nhất)', 'ten', 'trang_thai (đang dùng, ngừng dùng)', 'phien_ban', 'cap_nhat_luc'], relations: ['bản ghi đang được dùng ở nơi khác thì không xóa'] }],
  rules: [
    ['Dữ liệu hợp lệ của {feature}', 'Bản ghi của "{feature}" phải đủ trường bắt buộc và có mã không trùng.', '', 'Hệ thống không lưu và chỉ ra từng trường sai.', ['Một bản ghi thiếu tên và một bản ghi trùng mã', ['Lưu bản ghi thiếu tên', 'Lưu bản ghi trùng mã'], 'Cả hai bị từ chối với lời giải thích đúng trường.', 'Ngoại lệ']],
    ['Không ghi đè trong {feature}', 'Hai người cùng sửa một bản ghi của "{feature}" thì người lưu sau phải xem lại thay đổi của người lưu trước.', '', 'Hệ thống hiện cả hai bản và chờ người dùng chọn.', ['Hai người cùng mở một bản ghi', ['Người A sửa và lưu', 'Người B sửa trên bản cũ và lưu'], 'Người B nhận cảnh báo, thay đổi của A không bị mất.', 'Đồng thời']],
  ],
  useCase: {
    pre: ['{actor} đã đăng nhập và có quyền dùng "{feature}".'],
    flow: ['{actor} mở "{feature}" và tìm bản ghi', 'Hệ thống hiện kết quả trong phạm vi được xem', '{actor} thêm hoặc sửa thông tin', 'Hệ thống kiểm tra trường bắt buộc, mã trùng và phiên bản', 'Hệ thống lưu và ghi nhật ký'],
    exceptions: ['2a. Không có kết quả: hệ thống nói rõ và cho tạo mới.', '4a. Dữ liệu sai: hệ thống chỉ ra từng trường, giữ phần đã nhập.', '4b. Bản ghi vừa bị người khác sửa: hệ thống hiện hai bản để chọn.'],
    post: ['Bản ghi mới nhất được lưu, giá trị cũ còn trong nhật ký.'],
    ac: ['Given bản ghi hợp lệ, When lưu, Then bản ghi tìm thấy ngay bằng mã.', 'Given bản ghi đang được dùng ở nơi khác, When xóa, Then hệ thống từ chối và cho chuyển sang ngừng dùng.'],
  },
  apis: ['GET /api/v1/{path}?query= — Tra cứu trong "{feature}"', 'POST /api/v1/{path} — Thêm bản ghi', 'PATCH /api/v1/{path}/{id} — Sửa bản ghi'],
  screens: ['{feature}'],
  risk: { title: 'Dữ liệu nhập vào "{feature}" thiếu hoặc sai', category: 'Nghiệp vụ', probability: 2, impact: 2, mitigation: 'Kiểm tra ngay khi nhập, dùng danh sách chọn thay cho gõ tay.', contingency: 'Lọc bản ghi lỗi theo nhật ký và sửa hàng loạt có xác nhận.' },
};

const PATTERNS = BLUEPRINTS.map((b) => ({ ...b, pattern: words(b.match), usesPattern: b.uses && words(b.uses) }));

/** Đường dẫn API đọc được cho chức năng chưa có khuôn: "Tạo mã QR" thành "tao-ma-qr". */
function slug(name) {
  const plain = name.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase();
  return plain.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'ban-ghi';
}

const pascal = (path) => path.replace(/(?:^|-)([a-z0-9])/g, (_, c) => c.toUpperCase());

/** Thay {tên} trong mọi chuỗi của khuôn, kể cả chuỗi nằm trong danh sách. Tên lạ như {id} giữ nguyên. */
function fill(value, terms) {
  if (typeof value === 'string') return value.replace(/\{(actor|approver|feature|path|entity)\}/g, (_, key) => terms[key]);
  if (Array.isArray(value)) return value.map((v) => fill(v, terms));
  if (value && typeof value === 'object' && !(value instanceof RegExp)) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v, terms)]));
  }
  return value;
}

/** Khuôn nghiệp vụ của một chức năng, đã điền tên vai trò. */
export function blueprintFor(feature, { actor, approver }) {
  const found = PATTERNS.find((b) => b.pattern.test(feature.normalize('NFC')));
  const base = found || FALLBACK;
  const path = slug(feature);
  const filled = fill(base, { actor, approver, feature, path, entity: pascal(path) });
  return {
    ...filled,
    feature,
    actor,
    usesPattern: base.usesPattern,
    rules: filled.rules.map(([title, statement, exception, violation, [data, steps, expected, type]]) => ({
      title,
      statement,
      exception,
      violation,
      appliesTo: feature,
      test: { data, steps, expected, type },
    })),
  };
}
