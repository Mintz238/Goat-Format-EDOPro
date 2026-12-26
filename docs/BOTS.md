# Bot của từng đối thủ

Mỗi đối thủ có một bot WindBot riêng: 1 bộ bài = 1 lớp C# = 1 kế hoạch. Có 61 bot:

| Tệp trong `engine/windbot/Game/AI/Decks/` | Bot của ai | Số bot |
|---|---|---|
| `BotsCampaign1.cs`, `BotsCampaign2.cs` | nhân vật Chiến dịch (`data/bot_deck_specs.json`) | 33 |
| `BotsTournament.cs` | bộ bài giải đấu (`data/phantom_decks.json`) | 20 |
| `BotsJourney.cs` | kẻ địch chỉ có ở Hành Trình (`tools/build_journey_data.py`) | 8 |

Tên bot nằm ở trường `bot_ai` của dữ liệu. Tên không có trong mã (save cũ) dùng bot `Shadow`: bot này biết mọi kiểu bài, nên cũng lái bộ bài ngẫu nhiên của Giải Dự Thảo và trận trong ngày.

## Một bot gồm những gì

Phần chung cho mọi bot (`GoatBaseExecutor`, `GoatGenericLogic`, `GoatJourneyLogic`, `BotBurn`) lo luật chơi: tính trận chiến, tính lượt sau của đối thủ, đọc chữ trên lá bài, hiểu ấn ký và cường hoá của Hành Trình. Lớp của từng bot chỉ viết `Plan()`, bằng các từ trong `BotKit.cs`:

| Từ | Nghĩa |
|---|---|
| `Use`, `Call` | việc làm đầu tiên khi hợp lệ: kích hoạt, triệu hồi đặc biệt |
| `Rule` | điều kiện riêng thay cho luật chung của một lá |
| `Wish`, `WishSet` | muốn triệu hồi ngửa / đặt úp lá nào hơn |
| `Keep` | lá quý (giữ, tìm, gọi về trước) hoặc lá bỏ đi trước (số âm) |
| `Fetch`, `Flip`, `EquipFirst`, `Fusions` | tìm lá gì, lúc nào lật quái, trang bị cho ai, ghép ra ai |
| `Fear`, `SetLimit`, `CrashBonus` | sợ lượt sau của địch đến đâu, đặt bao nhiêu bài, quái nào nên lao vào chết |

Chiến thuật dùng ở nhiều bộ (Chaos, Goat, khoá bàn, burn, Rồng, Chiến Binh, Exodia, Toon…) là các mô-đun `Play…()` trong `BotCombos.cs`. Quy tắc cho bộ nhiều lá phá quái và quái tự úp lại nằm ở `BotTempo.cs`. Hằng số lá bài `C.…` nằm ở `BotCards.cs`, sinh bằng `python tools/gen_bot_cards.py`.

## Ba mức Dễ, Thường, Khó

Sảnh gửi số `Difficulty` 1–10 cho WindBot; bot đổi ra mức: 1–3 Dễ, 4–7 Thường, 8–10 Khó.

| | Dễ | Thường | Khó |
|---|---|---|---|
| Bỏ lỡ lá có thể kích hoạt (mỗi lá, mỗi lượt) | 60% (quái: 30%) | 28% (quái: 14%) | không |
| Chọn quái triệu hồi | sai lệch lớn | đôi khi chọn lá tốt thứ nhì | tốt nhất |
| Tính lượt sau của đối thủ | hầu như không | một nửa | đủ |
| Kế hoạch nhiều lá, đặt bài | đơn giản, đặt tối đa 2 | có | có, cùng các mẹo khó nhất |

Người chơi chọn ở Cài đặt, mục Trận đấu (`app/src/utils/botMode.ts`):

- **Tăng dần** (mặc định): Chiến dịch và Đấu Tự Do theo màu của đối thủ; Hành Trình theo độ sâu, đầu run Dễ, giữa Thường, cuối Khó; tinh anh và boss luôn khó hơn trận thường ở cùng vùng.
- **Dễ / Thường / Khó**: mọi bot luôn ở mức đó. Giải Dự Thảo giữ mức riêng của từng bàn.

## Đo bot

```
python tools/bot_lab.py run --tag thu --games 24 --bot <bản build mới> --vs <bản build cũ>
python tools/bot_lab.py run --tag muc --games 8 --difficulty 5 --difficulty-a 2   # Dễ đấu Thường
python tools/bot_lab.py report thu
```

Hai bên cầm cùng một bộ bài, nên trên 50% nghĩa là bản mới chơi hay hơn. Sai số với 24 trận mỗi bot là khoảng ±10 điểm: đừng sửa theo một phép đo ít trận.

Build một bản: trong `engine/windbot/net8`, `dotnet build WindBotAndroid.csproj -c Release -r win-x64 --self-contained -o <thư mục>`. Không dùng `System.Text.RegularExpressions` trong mã bot: bản .NET rút gọn trên điện thoại không có; trước khi phát hành phải chạy `tools/windbot_refcheck`.

Bản .NET rút gọn chỉ giữ các lớp ghi trong `engine/windbot/net8/DontTrimTypes.xml` (cả namespace `WindBot.Game.AI.Decks`). `windbot_refcheck` cũng kiểm tra rằng mọi tên `bot_ai` trong `data/` đều có trong bản build, vì thiếu tên thì đối thủ đó dùng bot `Shadow` mà không báo lỗi.

## Kết quả đo (2026-12-24)

| Phép đo (hai bên cầm cùng bộ bài) | Số trận | Tỉ lệ thắng |
|---|---|---|
| Bot riêng đấu bot chung cũ, bản cuối | 726 | 59,9% |
| Bot riêng đấu chính nó khi bỏ `Plan()` | 1464 | 55,5% |
| Dễ đấu Thường | 244 | 32,6% |
| Khó đấu Thường | 305 | 56,1% |

Không trận nào kẹt hoặc kết thúc lạ. Bản rút gọn như khi phát hành cũng đã chơi đủ 61 bot, mỗi bot một trận.

Bốn bot chưa hơn bot chung cũ khi gộp các lượt đo: YugiMaster, PhantomDuelist, Yugi và Strings 46–48% (trong khoảng sai số). Misawa, Marik và Odion từng đo được 39–42% với 64 trận; đo lại sau đó, bản v2.2.0 của ba bot thắng bot chung cũ lần lượt 47%, 62% và 48% (96 trận mỗi bot).

### Ba bot Misawa, Odion, Marik sau lần sửa thứ hai (2026-12-24)

| Bot | Đấu với bản v2.2.0, cùng bộ bài (230 trận) | Đấu với bốn bộ khác: bản mới / v2.2.0 (168 trận mỗi bản) |
|---|---|---|
| Misawa | 60% | 50% / 49% |
| Odion | 51% | 45% / 41% |
| Marik | 49% | 88% / 89% |

Sai số khoảng ±3–4 điểm: chỉ Misawa hơn rõ. Marik đã mạnh sẵn. Odion chủ yếu bị giới hạn bởi bộ bài: quái nhỏ và năm lá bẫy phản phải bỏ một lá trên tay. Cả 61 bot so với v2.2.0: 49% (732 trận), tức các sửa đổi chung không làm bot nào mạnh hay yếu đi thấy được, nhưng bỏ được các nước đi sai rõ ràng:

- Mục tiêu "quái mạnh nhất của địch" từng là con đầu tiên đủ mạnh trên sân, không phải con mạnh nhất (`AIUtil.GetOneEnemyBetterThanValue`).
- Exiled Force đứng yên khi con đầu tiên đó yếu; nay nó phá con mạnh nhất từ 1500 công.
- Hai Waboku và Sakuretsu Armor từng cùng lật cho một đòn; nay một Waboku là đủ cho cả lượt.
- Shining Angel, Mystic Tomato không còn gọi quái Lật ra sân ở thế ngửa.
- Block Attack chỉ dùng khi mở đường cho đòn tấn công của mình.
- Không dùng Phép lên quái miễn nhiễm Phép, cũng không dùng khi Horus LV8 của địch đang ở trên sân.
- Magic Jammer và Divine Wrath cần một lá để bỏ: lá rẻ nhất được giữ trên tay thay vì úp xuống.
- Misawa không hiến tế Horus để gọi Horus khác hay Jinzo, và dùng Fissure, Smashing Ground sớm hơn (`BotTempo.cs`).
- Des Lacooda, Swarm of Scarabs, Swarm of Locusts và Guardian Sphinx luôn úp lại trước khi hết lượt.

Các luật khác đã thử rồi bỏ vì không hơn khi đo lại với hạt giống mới: Sakuretsu, Compulsory và Trap Hole tích cực hơn, úp quái chiêu mộ làm vật tế, Ojama Trio và Wave-Motion Cannon sớm hơn, nâng giá trị của quái tự úp. Kết quả đẹp của một lượt đo 120–130 trận (tới 62%) nhiều lần biến mất ở lượt sau: chỉ giữ luật còn hơn ở hạt giống khác.

## Vì sao có `tools/patch_scripts.py`

Ba quái Toon (Toon Mermaid, Blue-Eyes Toon Dragon, Toon Summoned Skull) vẫn được mời triệu hồi khi sân đã đầy; bot nhận lời mãi và trận đứng hình. Tệp này sửa script lá bài mỗi khi `build_goat_pool.py` chép lại. Từ đó tệp cũng giữ mọi bản vá cho lá bài chạy khác với chữ in trên bài (lý do ghi ngay trên từng bản vá). Ngoài ra `GameAI.cs` không thử lại một lần triệu hồi đặc biệt đã thử trong lượt.
