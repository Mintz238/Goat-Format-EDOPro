#include "game_config.h"
#include <cmath>
#include <irrlicht.h>
#include "campaign_mode.h"
#include "duel_fx.h"
#include "duel_theme.h"
#include "game.h"
#include "materials.h"
#include "client_card.h"
#include "deck_manager.h"
#include "duelclient.h"
#include "CGUITTFont/CGUITTFont.h"
#include "CGUIImageButton/CGUIImageButton.h"
#include "custom_skin_enum.h"
#include "image_manager.h"
#include "fmt.h"
#include <algorithm>
#include <functional>
#include <string>
#include <unordered_map>
#include <vector>

// ---------------------------------------------------------------------------------------------
// Rarity foil for the in-duel card panel (S / SS / SSS): glints sit on the picture's own bright
// detail, the sweep only lights those cells, the frame behind keeps a generic sweep.
// ---------------------------------------------------------------------------------------------
namespace {
struct FoilSpot { float x, y, s; }; // 0..1 inside the art window, s = strength 0..1
struct FoilDetail {
	std::vector<FoilSpot> glints;
	irr::video::ITexture* tex = nullptr; // smooth highlight map: white, alpha = highlight strength
};
std::unordered_map<uint32_t, FoilDetail> s_foilDetail;

void FoilBoxBlur(const float* src, float* dst, int w, int h, int r) {
	std::vector<float> tmp(static_cast<size_t>(w) * h);
	for(int y = 0; y < h; y++)
		for(int x = 0; x < w; x++) {
			float sum = 0.0f;
			int n = 0;
			for(int d = -r; d <= r; d++) {
				const int xx = x + d;
				if(xx < 0 || xx >= w) continue;
				sum += src[y * w + xx];
				n++;
			}
			tmp[y * w + x] = sum / static_cast<float>(n);
		}
	for(int y = 0; y < h; y++)
		for(int x = 0; x < w; x++) {
			float sum = 0.0f;
			int n = 0;
			for(int d = -r; d <= r; d++) {
				const int yy = y + d;
				if(yy < 0 || yy >= h) continue;
				sum += tmp[yy * w + x];
				n++;
			}
			dst[y * w + x] = sum / static_cast<float>(n);
		}
}

// Layer maths on the art window: picture minus its own blur = what stands out (highlights, fine
// bright detail). That map becomes a smooth alpha texture, and the star spots are its peaks.
FoilDetail ComputeFoilDetail(irr::video::IVideoDriver* driver, irr::video::ITexture* tex, uint32_t code) {
	constexpr int G = 128;
	FoilDetail out;
	static float lum[G * G], base[G * G], score[G * G], soft[G * G];
	bool ok = false;
	if(tex) {
		const auto fmt = tex->getColorFormat();
		const auto sz = tex->getOriginalSize();
		const int bpp = (fmt == irr::video::ECF_A8R8G8B8) ? 4 : ((fmt == irr::video::ECF_R8G8B8) ? 3 : 0);
		if(bpp && sz.Width > 16 && sz.Height > 16) {
			if(auto* data = static_cast<const uint8_t*>(tex->lock(irr::video::ETLM_READ_ONLY))) {
				const int pitch = static_cast<int>(tex->getPitch());
				const float x0 = sz.Width * 0.125f, x1 = sz.Width * 0.875f;
				const float y0 = sz.Height * 0.185f, y1 = sz.Height * 0.695f;
				for(int gy = 0; gy < G; gy++) {
					for(int gx = 0; gx < G; gx++) {
						float sum = 0.0f;
						for(int sy = 0; sy < 2; sy++)
							for(int sx = 0; sx < 2; sx++) {
								const int px = static_cast<int>(x0 + (x1 - x0) * (gx + (sx + 0.5f) / 2.0f) / G);
								const int py = static_cast<int>(y0 + (y1 - y0) * (gy + (sy + 0.5f) / 2.0f) / G);
								const uint8_t* p = data + py * pitch + px * bpp;
								sum += 0.2126f * p[2] + 0.7152f * p[1] + 0.0722f * p[0]; // stored B,G,R(,A)
							}
						lum[gy * G + gx] = sum / (4.0f * 255.0f);
					}
				}
				tex->unlock();
				ok = true;
			}
		}
	}
	if(ok) {
		FoilBoxBlur(lum, base, G, G, 10);
		for(int i = 0; i < G * G; i++) {
			const float t = std::min(1.0f, std::max(0.0f, (lum[i] - 0.55f) / 0.4f));
			const float bright = t * t * (3.0f - 2.0f * t);
			const float peak = std::max(0.0f, lum[i] - base[i]);
			score[i] = std::min(1.0f, bright * 0.55f + peak * 4.2f);
		}
		FoilBoxBlur(score, soft, G, G, 2);
		std::vector<uint32_t> px(static_cast<size_t>(G) * G);
		for(int i = 0; i < G * G; i++) {
			const irr::u32 a = static_cast<irr::u32>(std::min(1.0f, soft[i] * 1.5f) * 255.0f);
			px[i] = (a << 24) | 0x00ffffffu;
		}
		if(auto* img = driver->createImageFromData(irr::video::ECF_A8R8G8B8, irr::core::dimension2du(G, G), px.data(), false, false)) {
			const std::string name = "goat_foil_" + std::to_string(code);
			out.tex = driver->addTexture(irr::io::path(name.c_str()), img);
			img->drop();
		}
		// star spots: strongest local peaks, kept apart
		std::vector<FoilSpot> cand;
		for(int y = 8; y < G - 8; y++)
			for(int x = 8; x < G - 8; x++) {
				const float v = soft[y * G + x];
				if(v < 0.3f) continue;
				bool mx = true;
				for(int dy = -6; dy <= 6 && mx; dy++)
					for(int dx = -6; dx <= 6; dx++)
						if((dx || dy) && soft[(y + dy) * G + x + dx] > v) { mx = false; break; }
				if(mx) cand.push_back({(x + 0.5f) / G, (y + 0.5f) / G, std::min(1.0f, v * 1.3f)});
			}
		std::sort(cand.begin(), cand.end(), [](const FoilSpot& a, const FoilSpot& b) { return a.s > b.s; });
		for(const auto& c : cand) {
			bool apart = true;
			for(const auto& g : out.glints)
				if(std::hypot(g.x - c.x, g.y - c.y) < 0.22f) apart = false;
			if(apart) out.glints.push_back(c);
			if(out.glints.size() >= 6) break;
		}
	}
	// dark picture / unreadable texture: a few seeded spots so the card never looks dead
	const float seeds[3][3] = {{0.27f, 0.30f, 0.5f}, {0.72f, 0.62f, 0.45f}, {0.60f, 0.20f, 0.4f}};
	for(int i = 0; out.glints.size() < 3 && i < 3; i++)
		out.glints.push_back({seeds[i][0] + ((code >> (i * 3)) % 7) * 0.01f, seeds[i][1], seeds[i][2]});
	return out;
}

// soft diagonal band profile: u = position along the diagonal (0..1), c = band centre, bw = half width
float FoilBand(float u, float c, float bw) {
	const float d = std::fabs(u - c) / bw;
	if(d >= 1.0f) return 0.0f;
	const float v = std::cos(d * 1.5707963f);
	return v * v;
}

// Walks a grid over `r`; every cell gets the band value at its four corners (shared with its
// neighbours, so the result is smooth, not blocky) and is skipped when all four are ~0.
template<typename F>
void FoilCells(const irr::core::recti& r, int cols, int rowH, float centre, float bw, float floorA, F&& draw) {
	const int W = r.getWidth(), H = r.getHeight();
	if(W <= 0 || H <= 0) return;
	const int rows = std::max(1, (H + rowH - 1) / rowH);
	auto u = [&](float fx, float fy) { return fx * 0.55f + fy * 0.45f; };
	for(int row = 0; row < rows; row++) {
		const float fy0 = static_cast<float>(row) / rows, fy1 = static_cast<float>(row + 1) / rows;
		for(int col = 0; col < cols; col++) {
			const float fx0 = static_cast<float>(col) / cols, fx1 = static_cast<float>(col + 1) / cols;
			const float uu[4] = {u(fx0, fy0), u(fx1, fy0), u(fx0, fy1), u(fx1, fy1)}; // LU, RU, LD, RD
			float a[4];
			float mx = 0.0f;
			for(int k = 0; k < 4; k++) {
				a[k] = std::max(floorA, FoilBand(uu[k], centre, bw));
				mx = std::max(mx, a[k]);
			}
			if(mx < 0.01f) continue;
			const irr::core::recti cell(r.UpperLeftCorner.X + col * W / cols, r.UpperLeftCorner.Y + row * H / rows,
				r.UpperLeftCorner.X + (col + 1) * W / cols, r.UpperLeftCorner.Y + (row + 1) * H / rows);
			draw(cell, uu, a, fx0, fy0, fx1, fy1);
		}
	}
}

// 4-point star glint centred on (cx, cy), radius r, strength a 0..1
void DrawGlint(irr::video::IVideoDriver* driver, int cx, int cy, int r, float a, irr::video::SColor col) {
	if(a <= 0.02f || r < 2) return;
	const auto alpha = [&](float k) { return static_cast<irr::u32>(std::min(255.0f, 255.0f * a * k)); };
	const irr::video::SColor arm(alpha(0.85f), col.getRed(), col.getGreen(), col.getBlue());
	const irr::video::SColor armEnd(0, col.getRed(), col.getGreen(), col.getBlue());
	const irr::video::SColor core(alpha(1.0f), 255, 255, 255);
	const int t = std::max(1, r / 5);
	// horizontal arm: fades towards both ends
	driver->draw2DRectangle(irr::core::recti(cx - r, cy - t / 2, cx, cy - t / 2 + t), armEnd, arm, armEnd, arm);
	driver->draw2DRectangle(irr::core::recti(cx, cy - t / 2, cx + r, cy - t / 2 + t), arm, armEnd, arm, armEnd);
	// vertical arm
	driver->draw2DRectangle(irr::core::recti(cx - t / 2, cy - r, cx - t / 2 + t, cy), armEnd, armEnd, arm, arm);
	driver->draw2DRectangle(irr::core::recti(cx - t / 2, cy, cx - t / 2 + t, cy + r), arm, arm, armEnd, armEnd);
	const int c = std::max(1, r / 4);
	driver->draw2DRectangle(core, irr::core::recti(cx - c / 2, cy - c / 2, cx - c / 2 + c, cy - c / 2 + c));
}

float FoilTwinkle(irr::u32 nowMs, irr::u32 period, irr::u32 offset) {
	const float ph = static_cast<float>((nowMs + offset) % period) / static_cast<float>(period);
	const float v = std::sin(ph * 3.14159265f);
	return v * v * v * v;
}

irr::video::SColor FoilHue(float h, irr::u32 a) {
	const float r = 0.5f + 0.5f * std::sin(h);
	const float g = 0.5f + 0.5f * std::sin(h + 2.094f);
	const float b = 0.5f + 0.5f * std::sin(h + 4.188f);
	return irr::video::SColor(a, static_cast<irr::u32>(120 + 135 * r), static_cast<irr::u32>(120 + 135 * g), static_cast<irr::u32>(120 + 135 * b));
}
}

namespace ygo {
void Game::DrawSelectionLine(const Materials::QuadVertex vec, bool strip, int width, irr::video::SColor color) {
	driver->setMaterial(matManager.mOutLine);
	if(strip && !gGameConfig->dotted_lines) {
		int pattern = linePatternD3D - 14;
		bool swap = false;
		if(linePatternD3D < 15) {
			pattern += 15;
			swap = true;
		}
		auto drawLine = [&](const auto& pos1, const auto& pos2) -> void {
			if(swap)
				driver->draw3DLineW(pos1 + (pos2 - pos1) * (pattern) / 15.0, pos2, color, width);
			else
				driver->draw3DLineW(pos1, pos1 + (pos2 - pos1) * (pattern) / 15.0, color, width);
		};
		drawLine(vec[0].Pos, vec[1].Pos);
		drawLine(vec[1].Pos, vec[3].Pos);
		drawLine(vec[3].Pos, vec[2].Pos);
		drawLine(vec[2].Pos, vec[0].Pos);
	} else {
		const std::array<irr::core::vector3df, 4> pos{ vec[0].Pos, vec[1].Pos, vec[3].Pos, vec[2].Pos };
		driver->draw3DShapeW(pos.data(), static_cast<irr::u32>(pos.size()), color, width, strip ? linePatternGL : 0xffff);
	}
}
void Game::DrawBackGround() {
	static float selFieldAlpha = 255;
	static float selFieldDAlpha = -10;
	//draw field spell card
	driver->setTransform(irr::video::ETS_WORLD, irr::core::IdentityMatrix);
	auto tfield = [dfield = dInfo.duel_field] {
		switch(dfield) {
		case 1:
		case 2:
			return 2;
		case 3:
			return 0;
		case 4:
			return 1;
		default:
			return 3;
		}
	}();
	auto DrawTextureRect = [this](Materials::QuadVertex vertices, irr::video::ITexture* texture) {
		matManager.mTexture.setTexture(0, texture);
		driver->setMaterial(matManager.mTexture);
		driver->drawVertexPrimitiveList(vertices, 4, matManager.iRectangle, 2);
	};
	const int three_columns = dInfo.HasFieldFlag(DUEL_3_COLUMNS_FIELD);
	auto DrawFieldSpell = [&]() -> bool {
		if(!gGameConfig->draw_field_spell)
			return false;
		uint32_t fieldcode1 = 0;
		if(dField.szone[0][5] && dField.szone[0][5]->position & POS_FACEUP)
			fieldcode1 = dField.szone[0][5]->code;
		uint32_t fieldcode2 = 0;
		if(dField.szone[1][5] && dField.szone[1][5]->position & POS_FACEUP)
			fieldcode2 = dField.szone[1][5]->code;
		auto both = fieldcode1 | fieldcode2;
		if(both == 0)
			return false;
		if(fieldcode1 == 0 || fieldcode2 == 0 || fieldcode1 == fieldcode2) {
			auto* texture = imageManager.GetTextureField(both);
			if(texture)
				DrawTextureRect(matManager.vFieldSpell[three_columns], texture);
			return texture;
		}
		auto* texture1 = imageManager.GetTextureField(fieldcode1);
		if(texture1)
			DrawTextureRect(matManager.vFieldSpell1[three_columns], texture1);
		auto texture2 = imageManager.GetTextureField(fieldcode2);
		if(texture2)
			DrawTextureRect(matManager.vFieldSpell2[three_columns], texture2);
		return texture1 || texture2;
	};

	//draw field
	DrawTextureRect(matManager.vField, DrawFieldSpell() ? imageManager.tFieldTransparent[three_columns][tfield] : imageManager.tField[three_columns][tfield]);

	driver->setMaterial(matManager.mBackLine);
	//select field
	if((dInfo.curMsg == MSG_SELECT_PLACE || dInfo.curMsg == MSG_SELECT_DISFIELD || dInfo.curMsg == MSG_HINT) && dField.selectable_field) {
		irr::video::SColor outline_color = skin::DUELFIELD_SELECTABLE_FIELD_OUTLINE_VAL;
		auto markZone = [&](const auto& v, bool chosen) {
			if(DuelFx::GetLevel() == DuelFx::OFF)
				return DrawSelectionLine(v, !chosen, 2, outline_color);
			DrawSelectionLine(v, false, 2, outline_color);
			DuelFx::MarkPick((v[0].Pos.X + v[1].Pos.X) / 2, (v[0].Pos.Y + v[2].Pos.Y) / 2, std::abs(v[1].Pos.X - v[0].Pos.X), std::abs(v[2].Pos.Y - v[0].Pos.Y), outline_color.color, chosen);
		};
		uint32_t filter = 0x1;
		for (int i = 0; i < 7; ++i, filter <<= 1) {
			if (dField.selectable_field & filter)
				markZone(matManager.vFieldMzone[0][i], dField.selected_field & filter);
		}
		filter = 0x100;
		for (int i = 0; i < 8; ++i, filter <<= 1) {
			if (dField.selectable_field & filter)
				markZone(matManager.getSzone()[0][i], dField.selected_field & filter);
		}
		filter = 0x10000;
		for (int i = 0; i < 7; ++i, filter <<= 1) {
			if (dField.selectable_field & filter)
				markZone(matManager.vFieldMzone[1][i], dField.selected_field & filter);
		}
		filter = 0x1000000;
		for (int i = 0; i < 8; ++i, filter <<= 1) {
			if (dField.selectable_field & filter)
				markZone(matManager.getSzone()[1][i], dField.selected_field & filter);
		}
	}
	//disabled field
	{
		irr::video::SColor disabled_color = skin::DUELFIELD_DISABLED_FIELD_COLOR_VAL;
		uint32_t filter = 0x1;
		for (int i = 0; i < 7; ++i, filter <<= 1) {
			if (dField.disabled_field & filter) {
				driver->draw3DLine(matManager.vFieldMzone[0][i][0].Pos, matManager.vFieldMzone[0][i][3].Pos, disabled_color);
				driver->draw3DLine(matManager.vFieldMzone[0][i][1].Pos, matManager.vFieldMzone[0][i][2].Pos, disabled_color);
			}
		}
		filter = 0x100;
		for (int i = 0; i < 8; ++i, filter <<= 1) {
			if (dField.disabled_field & filter) {
				driver->draw3DLine(matManager.getSzone()[0][i][0].Pos, matManager.getSzone()[0][i][3].Pos, disabled_color);
				driver->draw3DLine(matManager.getSzone()[0][i][1].Pos, matManager.getSzone()[0][i][2].Pos, disabled_color);
			}
		}
		filter = 0x10000;
		for (int i = 0; i < 7; ++i, filter <<= 1) {
			if (dField.disabled_field & filter) {
				driver->draw3DLine(matManager.vFieldMzone[1][i][0].Pos, matManager.vFieldMzone[1][i][3].Pos, disabled_color);
				driver->draw3DLine(matManager.vFieldMzone[1][i][1].Pos, matManager.vFieldMzone[1][i][2].Pos, disabled_color);
			}
		}
		filter = 0x1000000;
		for (int i = 0; i < 8; ++i, filter <<= 1) {
			if (dField.disabled_field & filter) {
				driver->draw3DLine(matManager.getSzone()[1][i][0].Pos, matManager.getSzone()[1][i][3].Pos, disabled_color);
				driver->draw3DLine(matManager.getSzone()[1][i][1].Pos, matManager.getSzone()[1][i][2].Pos, disabled_color);
			}
		}
	}
	auto setAlpha = [](irr::video::SMaterial& material, const irr::video::SColor& color) {
		uint32_t endalpha = std::round(color.getAlpha() * (selFieldAlpha - 5.0) * (0.005));
		material.DiffuseColor = endalpha << 24;
		material.AmbientColor = color;
	};
	//current sel
	if(dField.hovered_location == 0 || dField.hovered_location == LOCATION_HAND || dField.hovered_location == POSITION_HINT)
		return;
	if(!dInfo.HasFieldFlag(DUEL_EMZONE) && dField.hovered_location == LOCATION_MZONE && dField.hovered_sequence > 4)
		return;
	if((!dInfo.HasFieldFlag(DUEL_SEPARATE_PZONE) && dField.hovered_location == LOCATION_SZONE && dField.hovered_sequence > 5))
		return;
	setAlpha(matManager.mLinkedField, skin::DUELFIELD_LINKED_VAL);
	setAlpha(matManager.mMutualLinkedField, skin::DUELFIELD_MUTUAL_LINKED_VAL);
	selFieldAlpha += selFieldDAlpha * (float)delta_time * 60.0f / 1000.0f;
	if(selFieldAlpha <= 5) {
		selFieldAlpha = 5;
		selFieldDAlpha = 10;
	}
	if(selFieldAlpha >= 205) {
		selFieldAlpha = 205;
		selFieldDAlpha = -10;
	}
	setAlpha(matManager.mSelField, skin::DUELFIELD_HOVERED_VAL);
	const irr::video::S3DVertex* vertex = nullptr;
	if(dField.hovered_location == LOCATION_DECK)
		vertex = matManager.getDeck()[dField.hovered_controler];
	else if(dField.hovered_location == LOCATION_MZONE) {
		vertex = matManager.vFieldMzone[dField.hovered_controler][dField.hovered_sequence];
		ClientCard* pcard = dField.mzone[dField.hovered_controler][dField.hovered_sequence];
		if(pcard && (pcard->type & TYPE_LINK) && (pcard->position & POS_FACEUP)) {
			DrawLinkedZones(pcard);
		}
	} else if(dField.hovered_location == LOCATION_SZONE) {
		vertex = matManager.getSzone()[dField.hovered_controler][dField.hovered_sequence];
		ClientCard* pcard = dField.szone[dField.hovered_controler][dField.hovered_sequence];
		if(pcard && (pcard->type & TYPE_LINK) && (pcard->position & POS_FACEUP))
			DrawLinkedZones(pcard);
	} else if(dField.hovered_location == LOCATION_GRAVE)
		vertex = matManager.getGrave()[dField.hovered_controler];
	else if(dField.hovered_location == LOCATION_REMOVED)
		vertex = matManager.getRemove()[dField.hovered_controler];
	else if(dField.hovered_location == LOCATION_EXTRA)
		vertex = matManager.getExtra()[dField.hovered_controler];
	if(!vertex)
		return;
	driver->setMaterial(matManager.mSelField);
	driver->drawVertexPrimitiveList(vertex, 4, matManager.iRectangle, 2);
}
void Game::DrawLinkedZones(ClientCard* pcard) {
	auto CheckMutual = [&](ClientCard* pcard, int mark)->bool {
		driver->setMaterial(matManager.mLinkedField);
		if(pcard && pcard->type & TYPE_LINK && pcard->link_marker & mark) {
			driver->setMaterial(matManager.mMutualLinkedField);
			return true;
		}
		return false;
	};
	const int mark = pcard->link_marker;
	ClientCard* pcard2;
	const uint32_t three_columns = dInfo.HasFieldFlag(DUEL_3_COLUMNS_FIELD);
	if(dField.hovered_location == LOCATION_SZONE) {
		if(dField.hovered_sequence > 4)
			return;
		if(mark & LINK_MARKER_TOP_LEFT && dField.hovered_sequence > (0 + three_columns)) {
			pcard2 = dField.mzone[dField.hovered_controler][dField.hovered_sequence - 1];
			CheckMutual(pcard2, LINK_MARKER_BOTTOM_RIGHT);
			driver->drawVertexPrimitiveList(&matManager.vFieldMzone[dField.hovered_controler][dField.hovered_sequence - 1], 4, matManager.iRectangle, 2);
		}
		if(mark & LINK_MARKER_TOP) {
			pcard2 = dField.mzone[dField.hovered_controler][dField.hovered_sequence];
			CheckMutual(pcard2, LINK_MARKER_BOTTOM);
			driver->drawVertexPrimitiveList(&matManager.vFieldMzone[dField.hovered_controler][dField.hovered_sequence], 4, matManager.iRectangle, 2);
		}
		if(mark & LINK_MARKER_TOP_RIGHT && dField.hovered_sequence < (4 - three_columns)) {
			pcard2 = dField.mzone[dField.hovered_controler][dField.hovered_sequence + 1];
			CheckMutual(pcard2, LINK_MARKER_BOTTOM_LEFT);
			driver->drawVertexPrimitiveList(&matManager.vFieldMzone[dField.hovered_controler][dField.hovered_sequence + 1], 4, matManager.iRectangle, 2);
		}
		if(mark & LINK_MARKER_LEFT && dField.hovered_sequence >(0 + three_columns)) {
			pcard2 = dField.szone[dField.hovered_controler][dField.hovered_sequence - 1];
			CheckMutual(pcard2, LINK_MARKER_RIGHT);
			driver->drawVertexPrimitiveList(&matManager.getSzone()[dField.hovered_controler][dField.hovered_sequence - 1], 4, matManager.iRectangle, 2);
		}
		if(mark & LINK_MARKER_RIGHT && dField.hovered_sequence < (4 - three_columns)) {
			pcard2 = dField.szone[dField.hovered_controler][dField.hovered_sequence + 1];
			CheckMutual(pcard2, LINK_MARKER_LEFT);
			driver->drawVertexPrimitiveList(&matManager.getSzone()[dField.hovered_controler][dField.hovered_sequence + 1], 4, matManager.iRectangle, 2);
		}
		return;
	}
	if (dField.hovered_sequence < 5) {
		if (mark & LINK_MARKER_LEFT && dField.hovered_sequence > (0 + three_columns)) {
			pcard2 = dField.mzone[dField.hovered_controler][dField.hovered_sequence - 1];
			CheckMutual(pcard2, LINK_MARKER_RIGHT);
			driver->drawVertexPrimitiveList(&matManager.vFieldMzone[dField.hovered_controler][dField.hovered_sequence - 1], 4, matManager.iRectangle, 2);
		}
		if (mark & LINK_MARKER_RIGHT && dField.hovered_sequence < (4 - three_columns)) {
			pcard2 = dField.mzone[dField.hovered_controler][dField.hovered_sequence + 1];
			CheckMutual(pcard2, LINK_MARKER_LEFT);
			driver->drawVertexPrimitiveList(&matManager.vFieldMzone[dField.hovered_controler][dField.hovered_sequence + 1], 4, matManager.iRectangle, 2);
		}
		if(mark & LINK_MARKER_BOTTOM_LEFT && dField.hovered_sequence > (0 + three_columns)) {
			pcard2 = dField.szone[dField.hovered_controler][dField.hovered_sequence - 1];
			if(CheckMutual(pcard2, LINK_MARKER_TOP_RIGHT))
				driver->drawVertexPrimitiveList(&matManager.getSzone()[dField.hovered_controler][dField.hovered_sequence - 1], 4, matManager.iRectangle, 2);
		}
		if(mark & LINK_MARKER_BOTTOM_RIGHT && dField.hovered_sequence < (4 - three_columns)) {
			pcard2 = dField.szone[dField.hovered_controler][dField.hovered_sequence + 1];
			if(CheckMutual(pcard2, LINK_MARKER_TOP_LEFT))
				driver->drawVertexPrimitiveList(&matManager.getSzone()[dField.hovered_controler][dField.hovered_sequence + 1], 4, matManager.iRectangle, 2);
		}
		if(mark & LINK_MARKER_BOTTOM) {
			pcard2 = dField.szone[dField.hovered_controler][dField.hovered_sequence];
			if(CheckMutual(pcard2, LINK_MARKER_TOP))
				driver->drawVertexPrimitiveList(&matManager.getSzone()[dField.hovered_controler][dField.hovered_sequence], 4, matManager.iRectangle, 2);
		}
		if(dInfo.HasFieldFlag(DUEL_EMZONE)) {
			if ((mark & LINK_MARKER_TOP_LEFT && dField.hovered_sequence == 2)
				|| (mark & LINK_MARKER_TOP && dField.hovered_sequence == 1)
				|| (mark & LINK_MARKER_TOP_RIGHT && dField.hovered_sequence == 0)) {
				int other_mark = (dField.hovered_sequence == 2) ? LINK_MARKER_BOTTOM_RIGHT : (dField.hovered_sequence == 1) ? LINK_MARKER_BOTTOM : LINK_MARKER_BOTTOM_LEFT;
				pcard2 = dField.mzone[dField.hovered_controler][5];
				if (!pcard2) {
					pcard2 = dField.mzone[1 - dField.hovered_controler][6];
					other_mark = (dField.hovered_sequence == 2) ? LINK_MARKER_TOP_LEFT : (dField.hovered_sequence == 1) ? LINK_MARKER_TOP : LINK_MARKER_TOP_RIGHT;
				}
				CheckMutual(pcard2, other_mark);
				driver->drawVertexPrimitiveList(&matManager.vFieldMzone[dField.hovered_controler][5], 4, matManager.iRectangle, 2);
			}
			if ((mark & LINK_MARKER_TOP_LEFT && dField.hovered_sequence == 4)
				|| (mark & LINK_MARKER_TOP && dField.hovered_sequence == 3)
				|| (mark & LINK_MARKER_TOP_RIGHT && dField.hovered_sequence == 2)) {
				int other_mark = (dField.hovered_sequence == 4) ? LINK_MARKER_BOTTOM_RIGHT : (dField.hovered_sequence == 3) ? LINK_MARKER_BOTTOM : LINK_MARKER_BOTTOM_LEFT;
				pcard2 = dField.mzone[dField.hovered_controler][6];
				if (!pcard2) {
					pcard2 = dField.mzone[1 - dField.hovered_controler][5];
					other_mark = (dField.hovered_sequence == 4) ? LINK_MARKER_TOP_LEFT : (dField.hovered_sequence == 3) ? LINK_MARKER_TOP : LINK_MARKER_TOP_RIGHT;
				}
				CheckMutual(pcard2, other_mark);
				driver->drawVertexPrimitiveList(&matManager.vFieldMzone[dField.hovered_controler][6], 4, matManager.iRectangle, 2);
			}
		}
	} else {
		int swap = (dField.hovered_sequence == 5) ? 0 : 2;
		if (mark & LINK_MARKER_BOTTOM_LEFT && !(three_columns && swap == 0)) {
			pcard2 = dField.mzone[dField.hovered_controler][0 + swap];
			CheckMutual(pcard2, LINK_MARKER_TOP_RIGHT);
			driver->drawVertexPrimitiveList(&matManager.vFieldMzone[dField.hovered_controler][0 + swap], 4, matManager.iRectangle, 2);
		}
		if (mark & LINK_MARKER_BOTTOM) {
			pcard2 = dField.mzone[dField.hovered_controler][1 + swap];
			CheckMutual(pcard2, LINK_MARKER_TOP);
			driver->drawVertexPrimitiveList(&matManager.vFieldMzone[dField.hovered_controler][1 + swap], 4, matManager.iRectangle, 2);
		}
		if (mark & LINK_MARKER_BOTTOM_RIGHT && !(three_columns && swap == 2)) {
			pcard2 = dField.mzone[dField.hovered_controler][2 + swap];
			CheckMutual(pcard2, LINK_MARKER_TOP_LEFT);
			driver->drawVertexPrimitiveList(&matManager.vFieldMzone[dField.hovered_controler][2 + swap], 4, matManager.iRectangle, 2);
		}
		if (mark & LINK_MARKER_TOP_LEFT && !(three_columns && swap == 0)) {
			pcard2 = dField.mzone[1 - dField.hovered_controler][4 - swap];
			CheckMutual(pcard2, LINK_MARKER_TOP_LEFT);
			driver->drawVertexPrimitiveList(&matManager.vFieldMzone[1 - dField.hovered_controler][4 - swap], 4, matManager.iRectangle, 2);
		}
		if (mark & LINK_MARKER_TOP) {
			pcard2 = dField.mzone[1 - dField.hovered_controler][3 - swap];
			CheckMutual(pcard2, LINK_MARKER_TOP);
			driver->drawVertexPrimitiveList(&matManager.vFieldMzone[1 - dField.hovered_controler][3 - swap], 4, matManager.iRectangle, 2);
		}
		if (mark & LINK_MARKER_TOP_RIGHT && !(three_columns && swap == 2)) {
			pcard2 = dField.mzone[1 - dField.hovered_controler][2 - swap];
			CheckMutual(pcard2, LINK_MARKER_TOP_RIGHT);
			driver->drawVertexPrimitiveList(&matManager.vFieldMzone[1 - dField.hovered_controler][2 - swap], 4, matManager.iRectangle, 2);
		}
	}
}
void Game::DrawCards() {
	for(auto& pcard : dField.overlay_cards)
		DrawCard(pcard);
	for(int p = 0; p < 2; ++p) {
		for(auto& pcard : dField.mzone[p])
			if(pcard)
				DrawCard(pcard);
		for(auto& pcard : dField.szone[p])
			if(pcard)
				DrawCard(pcard);
		for(auto& pcard : dField.deck[p])
			DrawCard(pcard);
		for(auto& pcard : dField.hand[p])
			DrawCard(pcard);
		for(auto& pcard : dField.grave[p])
			DrawCard(pcard);
		for(auto& pcard : dField.remove[p])
			DrawCard(pcard);
		for(auto& pcard : dField.extra[p])
			DrawCard(pcard);
		if(dField.skills[p])
			DrawCard(dField.skills[p]);
	}
}
void Game::DrawCard(ClientCard* pcard) {
	const bool effects = DuelFx::GetLevel() != DuelFx::OFF;
	if(pcard->aniFrame > pcard->moveLast)
		pcard->moveTotal = pcard->aniFrame; // a new move started
	if(pcard->aniFrame > 0) {
		uint32_t movetime = std::min<uint32_t>(delta_time, pcard->aniFrame);
		if(pcard->is_moving) {
			pcard->curPos += (pcard->dPos * movetime);
			pcard->curRot += (pcard->dRot * movetime);
			pcard->mTransform.setTranslation(pcard->curPos);
			pcard->mTransform.setRotationRadians(pcard->curRot);
		}
		if(pcard->is_fading)
			pcard->curAlpha += pcard->dAlpha * movetime;
		pcard->aniFrame -= movetime;
		if(pcard->aniFrame <= 0) {
			pcard->aniFrame = 0;
			pcard->is_moving = false;
			pcard->is_fading = false;
			if(std::exchange(pcard->refresh_on_stop, false))
				pcard->UpdateDrawCoordinates(true);
		}
	}
	pcard->moveLast = pcard->aniFrame;
	matManager.mCard.AmbientColor = 0xffffffff;
	matManager.mCard.DiffuseColor = ((int)std::round(pcard->curAlpha) << 24) | 0xffffff;
	irr::core::vector3df offset;
	float scale = 1.0f, roll = 0.0f;
	bool posed = effects && DuelFx::Pose(pcard, offset, scale, roll);
	if(effects && pcard->is_moving && pcard->aniFrame > 0 && pcard->moveTotal > 0) {
		// the move itself is linear in time: show it slowing down, and lift the card on longer ways
		const float total = static_cast<float>(pcard->moveTotal);
		const float t = 1.0f - pcard->aniFrame / total;
		const auto way = pcard->dPos * total;
		const float length = std::sqrt(way.X * way.X + way.Y * way.Y);
		const float arc = std::sin(t * irr::core::PI) * std::min(1.0f, length / 3.0f);
		offset += way * (DuelFx::OutCubic(t) - t);
		offset.Z += 0.7f * arc;
		scale *= 1.0f + 0.08f * arc;
		posed = true;
	}
	if(posed) {
		irr::core::matrix4 local, size;
		local.setRotationRadians({ 0, 0, roll });
		size.setScale(scale);
		auto world = pcard->mTransform * (local * size);
		world.setTranslation(pcard->mTransform.getTranslation() + offset);
		driver->setTransform(irr::video::ETS_WORLD, world);
	} else
		driver->setTransform(irr::video::ETS_WORLD, pcard->mTransform);
	auto m22 = pcard->mTransform(2, 2);
	if(m22 > -0.99 || pcard->is_moving) {
		matManager.mCard.setTexture(0, imageManager.GetTextureCard(pcard->code, imgType::ART));
		driver->setMaterial(matManager.mCard);
		driver->drawVertexPrimitiveList(matManager.vCardFront, 4, matManager.iRectangle, 2);
	}
	if(m22 < 0.99 || pcard->is_moving) {
		auto txt = imageManager.GetTextureCard(pcard->cover, imgType::COVER);
		if(txt == imageManager.tCover[0]) {
			matManager.mCard.setTexture(0, imageManager.tCover[pcard->controler]);
		} else {
			matManager.mCard.setTexture(0, imageManager.GetTextureCard(pcard->cover, imgType::COVER));
		}
		driver->setMaterial(matManager.mCard);
		driver->drawVertexPrimitiveList(matManager.vCardBack, 4, matManager.iRectangle, 2);
	}
	if(CampaignMode::IsJourneyMode() && pcard->code >= 1900000000 && (m22 > -0.99 || pcard->is_moving)) {
		// Modified Journey cards glow on field and in hand in their highest modifier tier's colour.
		int8_t modTier = -1;
		for(wchar_t ch : gDataManager->GetText(pcard->code)) {
			if(ch >= 0xE000 && ch <= 0xE003) {
				int8_t t = static_cast<int8_t>(ch - 0xE000);
				if(t > modTier) modTier = t;
			}
		}
		if(modTier >= 0) {
			static const irr::u8 kModRgb[4][3] = {
				{210, 224, 240}, // C
				{92, 184, 255},  // B
				{208, 130, 255}, // A
				{255, 224, 102}, // S
			};
			const float pulse = 0.5f + 0.5f * std::sin(static_cast<float>(device->getTimer()->getTime() % 2000) / 2000.0f * 6.28318f);
			const irr::u32 aOuter = static_cast<irr::u32>(75 + 75 * pulse);
			const irr::u32 aInner = static_cast<irr::u32>(165 + 90 * pulse);
			const auto* rgb = kModRgb[modTier];
			DrawSelectionLine(matManager.vCardOutline, false, 6, irr::video::SColor(aOuter, rgb[0], rgb[1], rgb[2]));
			DrawSelectionLine(matManager.vCardOutline, false, 2, irr::video::SColor(aInner, rgb[0], rgb[1], rgb[2]));
		}
	}
	if(pcard->is_selectable && (pcard->location & 0xe)) {
		irr::video::SColor outline_color = skin::DUELFIELD_SELECTABLE_CARD_OUTLINE_VAL;
		if((pcard->location == LOCATION_HAND && pcard->code) || ((pcard->location & 0xc) && (pcard->position & POS_FACEUP)))
			DrawSelectionLine(matManager.vCardOutline, !pcard->is_selected, 2, outline_color);
		else
			DrawSelectionLine(matManager.vCardOutliner, !pcard->is_selected, 2, outline_color);
		if(pcard->location != LOCATION_HAND) {
			const bool side = pcard->location == LOCATION_MZONE && (pcard->position & POS_DEFENSE);
			DuelFx::MarkPick(pcard->curPos.X, pcard->curPos.Y, side ? 1.0f : 0.72f, side ? 0.72f : 1.0f, outline_color.color, pcard->is_selected);
		}
	}
	// Goat Pro: blinking frame on the cards that can be picked right now; red = mandatory.
	if(pcard->chain_pick != CHAIN_PICK_NONE && !pcard->is_moving) {
		const bool must = pcard->chain_pick == CHAIN_PICK_MANDATORY;
		const float period = must ? 700.0f : 1200.0f;
		const float pulse = 0.5f + 0.5f * std::sin(std::fmod(static_cast<float>(device->getTimer()->getTime()), period) / period * 6.28318f);
		const irr::u32 alpha = static_cast<irr::u32>(60 + 195 * pulse);
		const irr::video::SColor glow = must ? irr::video::SColor(alpha, 255, 70, 40) : irr::video::SColor(alpha, 80, 220, 255);
		auto& outline = ((pcard->location == LOCATION_HAND && pcard->code) || ((pcard->location & 0xc) && (pcard->position & POS_FACEUP)))
			? matManager.vCardOutline : matManager.vCardOutliner;
		DrawSelectionLine(outline, false, must ? 9 : 6, glow);
		DrawSelectionLine(outline, false, 3, irr::video::SColor(alpha, 255, 255, 255));
	}
	if(pcard->is_highlighting) {
		irr::video::SColor outline_color = skin::DUELFIELD_HIGHLIGHTING_CARD_OUTLINE_VAL;
		if((pcard->location == LOCATION_HAND && pcard->code) || ((pcard->location & 0xc) && (pcard->position & POS_FACEUP)))
			DrawSelectionLine(matManager.vCardOutline, true, 2, outline_color);
		else
			DrawSelectionLine(matManager.vCardOutliner, true, 2, outline_color);
	}
	if(pcard->is_showequip) {
		matManager.mTexture.setTexture(0, imageManager.tEquip);
		driver->setMaterial(matManager.mTexture);
		driver->drawVertexPrimitiveList(matManager.vSymbol, 4, matManager.iRectangle, 2);
	} else if(pcard->is_showtarget) {
		matManager.mTexture.setTexture(0, imageManager.tTarget);
		driver->setMaterial(matManager.mTexture);
		driver->drawVertexPrimitiveList(matManager.vSymbol, 4, matManager.iRectangle, 2);
	} else if(pcard->is_showchaintarget) {
		matManager.mTexture.setTexture(0, imageManager.tChainTarget);
		driver->setMaterial(matManager.mTexture);
		driver->drawVertexPrimitiveList(matManager.vSymbol, 4, matManager.iRectangle, 2);
	} else if((pcard->status & (STATUS_DISABLED | STATUS_FORBIDDEN))
		&& (pcard->location & LOCATION_ONFIELD) && (pcard->position & POS_FACEUP)) {
		matManager.mTexture.setTexture(0, imageManager.tNegated);
		driver->setMaterial(matManager.mTexture);
		driver->drawVertexPrimitiveList(matManager.vNegate, 4, matManager.iRectangle, 2);
	}
	if(pcard->is_moving)
		return;
	if(pcard->cmdFlag & COMMAND_ATTACK) {
		matManager.mTexture.setTexture(0, imageManager.tAttack);
		driver->setMaterial(matManager.mTexture);
		irr::core::matrix4 atk;
		atk.setTranslation(pcard->curPos + irr::core::vector3df(0, (pcard->controler == 0 ? -1 : 1) * (atkdy / 4.0f + 0.35f), 0.05f));
		atk.setRotationRadians(irr::core::vector3df(0, 0, pcard->controler == 0 ? 0 : irr::core::PI));
		driver->setTransform(irr::video::ETS_WORLD, atk);
		driver->drawVertexPrimitiveList(matManager.vSymbol, 4, matManager.iRectangle, 2);
	}
}
template<typename T>
inline void DrawShadowTextPos(irr::gui::CGUITTFont* font, const T& text, const irr::core::recti& shadowposition, const irr::core::recti& mainposition,
					   irr::video::SColor color = 0xffffffff, irr::video::SColor shadowcolor = 0xff000000, bool hcenter = false, bool vcenter = false, const irr::core::recti* clip = nullptr) {
	font->drawustring(text, shadowposition, shadowcolor, hcenter, vcenter, clip);
	font->drawustring(text, mainposition, color, hcenter, vcenter, clip);
}
//We don't want multiple function signatures per argument combination
template<typename T, typename... Args>
ForceInline void DrawShadowText(irr::gui::CGUITTFont* font, const T& text, const irr::core::recti& shadowposition, const irr::core::recti& padding, Args&&... args) {
	const irr::core::recti position(shadowposition.UpperLeftCorner.X + padding.UpperLeftCorner.X, shadowposition.UpperLeftCorner.Y + padding.UpperLeftCorner.Y,
									shadowposition.LowerRightCorner.X + padding.LowerRightCorner.X, shadowposition.LowerRightCorner.Y + padding.LowerRightCorner.Y);
	DrawShadowTextPos(font, text, shadowposition, position, std::forward<Args>(args)...);
}
void Game::DrawMisc() {
	const float twoPI = 2.0f * irr::core::PI;
	static float act_rot = 0.0f;
	//pre expanded version of setRotationRadians, we're only setting the z value, saves computations
	auto SetZRotation = [](irr::core::matrix4& mat) {
		mat[2] = mat[6] = mat[8] = mat[9] = 0;
		mat[10] = 1;
		const auto _cos = std::cos(act_rot);
		const auto _sin = std::sin(act_rot);
		mat[0] = mat[5] = _cos;
		mat[1] = _sin;
		mat[4] = -_sin;
	};
	const int three_columns = dInfo.HasFieldFlag(DUEL_3_COLUMNS_FIELD);
	irr::core::matrix4 im, ic, it;
	act_rot += (1.2f / 1000.0f) * delta_time;
	if(act_rot >= twoPI) {
		act_rot -= twoPI;
		//double branch to account for random instances where the value increases too much
		if(act_rot >= twoPI) {
			act_rot = fmod(act_rot, twoPI);
		}
	}
	SetZRotation(im);
	matManager.mTexture.setTexture(0, imageManager.tAct);
	driver->setMaterial(matManager.mTexture);

	auto drawact = [this, &im](const Materials::QuadVertex vertex, float zval) {
		im.setTranslation(irr::core::vector3df((vertex[0].Pos.X + vertex[1].Pos.X) / 2,
			(vertex[0].Pos.Y + vertex[2].Pos.Y) / 2, zval));
		driver->setTransform(irr::video::ETS_WORLD, im);
		driver->drawVertexPrimitiveList(matManager.vActivate, 4, matManager.iRectangle, 2);
	};

	for(int p = 0; p < 2; p++) {
		if(dField.deck_act[p])
			drawact(matManager.getDeck()[p], dField.deck[p].size() * 0.01f + 0.02f);
		if(dField.grave_act[p])
			drawact(matManager.getGrave()[p], dField.grave[p].size() * 0.01f + 0.02f);
		if(dField.remove_act[p])
			drawact(matManager.getRemove()[p], dField.remove[p].size() * 0.01f + 0.02f);
		if(dField.extra_act[p])
			drawact(matManager.getExtra()[p], dField.extra[p].size() * 0.01f + 0.02f);
		if(dField.pzone_act[p])
			drawact(matManager.getSzone()[p][dInfo.GetPzoneIndex(0)], 0.03f);
	}

	if(dField.conti_act) {
		im.setTranslation(irr::core::vector3df((matManager.vFieldContiAct[three_columns][0].X + matManager.vFieldContiAct[three_columns][1].X) / 2,
			(matManager.vFieldContiAct[three_columns][0].Y + matManager.vFieldContiAct[three_columns][2].Y) / 2, 0.03f));
		driver->setTransform(irr::video::ETS_WORLD, im);
		driver->drawVertexPrimitiveList(matManager.vActivate, 4, matManager.iRectangle, 2);
	}

	matManager.mTRTexture.AmbientColor = skin::DUELFIELD_CHAIN_COLOR_VAL;
	auto setCoords = [&](size_t i) {
		const auto div = i / 5;
		const auto mod = i % 5;
		matManager.vChainNum[0].TCoords = irr::core::vector2df(0.19375f * mod, 0.2421875f * div);
		matManager.vChainNum[1].TCoords = irr::core::vector2df(0.19375f * (mod + 1), 0.2421875f * div);
		matManager.vChainNum[2].TCoords = irr::core::vector2df(0.19375f * mod, 0.2421875f * (div + 1));
		matManager.vChainNum[3].TCoords = irr::core::vector2df(0.19375f * (mod + 1), 0.2421875f * (div + 1));
	};
	for(size_t i = 0; i < dField.chains.size(); ++i) {
		const auto& chain = dField.chains[i];
		if(chain.solved)
			break;
		matManager.mTRTexture.setTexture(0, imageManager.tChain);
		SetZRotation(ic);
		ic.setTranslation(chain.chain_pos);
		driver->setMaterial(matManager.mTRTexture);
		driver->setTransform(irr::video::ETS_WORLD, ic);
		driver->drawVertexPrimitiveList(matManager.vSymbol, 4, matManager.iRectangle, 2);
		it.setScale(0.6f * DuelFx::ChainPop(static_cast<int>(i) + 1));
		it.setTranslation(chain.chain_pos);
		matManager.mTRTexture.setTexture(0, imageManager.tNumber);
		setCoords(i);
		driver->setMaterial(matManager.mTRTexture);
		driver->setTransform(irr::video::ETS_WORLD, it);
		driver->drawVertexPrimitiveList(matManager.vChainNum, 4, matManager.iRectangle, 2);
	}
	if(lpframe > 0 && delta_frames) {
		dInfo.lp[lpplayer] -= lpd * std::min<int>(delta_frames, lpframe); // a slow frame must not count past the new LP
		dInfo.strLP[lpplayer] = epro::to_wstring(std::max(0, dInfo.lp[lpplayer]));
		lpcalpha -= 0x19 * delta_frames;
		lpframe -= delta_frames;
	}
	if(DuelTheme::Active())
		DrawThemedHud();
	else {
	//lp bar
	const auto& self = dInfo.isTeam1 ? dInfo.selfnames : dInfo.opponames;
	const auto& oppo = dInfo.isTeam1 ? dInfo.opponames : dInfo.selfnames;
	const bool p1Turn = ((dInfo.turn % 2 && dInfo.isFirst) || (!(dInfo.turn % 2) && !dInfo.isFirst));
	// where a bar's pale part ends: the LP that were just lost
	auto trail = [&](int player, int base) {
		return std::clamp(DuelFx::LpTrail(player, dInfo.lp[player]) / static_cast<float>(std::max(1, base)), 0.0f, 1.0f);
	};
	const auto p1Rect = Resize(327, 8, 630, 51 + static_cast<irr::s32>(23 * (self.size() - 1)));
	const auto p2Rect = Resize(689, 8, 991, 51 + static_cast<irr::s32>(23 * (oppo.size() - 1)));
	auto drawLpFrameBox = [&](const irr::core::recti& rc, bool active) {
		driver->draw2DRectangle(rc,
			irr::video::SColor(active ? 0xeb261c12 : 0xde18120c),
			irr::video::SColor(active ? 0xeb261c12 : 0xde18120c),
			irr::video::SColor(0xf00c0907),
			irr::video::SColor(0xf00c0907));
		const irr::video::SColor outCol = active ? irr::video::SColor(0xffffe278) : irr::video::SColor(0xff8c6828);
		driver->draw2DRectangleOutline(rc, outCol);
		if(active) {
			driver->draw2DRectangleOutline(irr::core::recti(rc.UpperLeftCorner.X + 1, rc.UpperLeftCorner.Y + 1, rc.LowerRightCorner.X - 1, rc.LowerRightCorner.Y - 1), irr::video::SColor(0xffc99838));
			driver->draw2DRectangle(irr::video::SColor(0x50ffe688), irr::core::recti(rc.UpperLeftCorner.X + 2, rc.UpperLeftCorner.Y + 2, rc.LowerRightCorner.X - 2, rc.UpperLeftCorner.Y + 4));
		}
	};
	drawLpFrameBox(p1Rect, p1Turn);
	drawLpFrameBox(p2Rect, !p1Turn);
	driver->draw2DImage(imageManager.tLPFrame, Resize(330, 10, 629, 30), irr::core::recti(0, 0, 200, 20), 0, 0, true);
	driver->draw2DImage(imageManager.tLPFrame, Resize(691, 10, 990, 30), irr::core::recti(0, 0, 200, 20), 0, 0, true);

#define SKCOLOR(what) skin::LPBAR_##what##_VAL
#define RECTCOLOR(what) SKCOLOR(what##_TOP_LEFT), SKCOLOR(what##_TOP_RIGHT), SKCOLOR(what##_BOTTOM_LEFT), SKCOLOR(what##_BOTTOM_RIGHT)
#define	DRAWRECT(rect_pos,what,clip) do { driver->draw2DRectangleClip(rect_pos, RECTCOLOR(what),nullptr,clip); } while(0)
	// Goat Pro Journey: each side's bar is scaled by its own starting LP, except the human's,
	// which is scaled by the run's max LP (the duel may start hurt), with the % shown next to the LP.
	const auto journeyLpCap = CampaignMode::IsJourneyMode() ? static_cast<int>(CampaignMode::Config().player_lp_cap) : 0;
	const int lpBase0 = journeyLpCap > 0 ? journeyLpCap : (dInfo.startlp_p[0] > 0 ? dInfo.startlp_p[0] : dInfo.startlp);
	const int lpBase1 = dInfo.startlp_p[1] > 0 ? dInfo.startlp_p[1] : dInfo.startlp;
	{
		const irr::video::SColor pale(0xc8fff0d0);
		if(const float t = trail(0, lpBase0); dInfo.lp[0] < t * lpBase0)
			driver->draw2DRectangle(pale, Resize(335, 12, 335 + static_cast<irr::s32>(290 * t), 28));
		if(const float t = trail(1, lpBase1); dInfo.lp[1] < t * lpBase1)
			driver->draw2DRectangle(pale, Resize(986 - static_cast<irr::s32>(290 * t), 12, 986, 28));
	}
	if(dInfo.lp[0]) {
		const auto lpbar_pos = Resize(335, 12, 625, 28);
		if(dInfo.lp[0] < lpBase0) {
			auto cliprect = Resize(335, 12, 335 + 290 * (dInfo.lp[0] / static_cast<double>(lpBase0)), 28);
			DRAWRECT(lpbar_pos, 1, &cliprect);
		} else {
			DRAWRECT(lpbar_pos, 1, nullptr);
		}
	}
	if(dInfo.lp[1] > 0) {
		const auto lpbar_pos = Resize(696, 12, 986, 28);
		if(dInfo.lp[1] < lpBase1) {
			auto cliprect = Resize(986 - 290 * (dInfo.lp[1] / static_cast<double>(lpBase1)), 12, 986, 28);
			DRAWRECT(lpbar_pos, 2, &cliprect);
		} else {
			DRAWRECT(lpbar_pos, 2, nullptr);
		}
	}

#undef SKCOLOR
#define SKCOLOR(what) skin::TIMEBAR_##what##_VAL

	if(!dInfo.isReplay && !dInfo.isSingleMode && dInfo.player_type < 7 && dInfo.time_limit) {
		auto rectpos = Resize(525, 34, 625, 44);
		auto cliprect = Resize(525, 34, 525 + dInfo.time_left[0] * 100 / dInfo.time_limit, 44);
		DRAWRECT(rectpos, 1, &cliprect);
		driver->draw2DRectangleOutline(rectpos, skin::TIMEBAR_1_OUTLINE_VAL);
		rectpos = Resize(695, 34, 795, 44);
		cliprect = Resize(795 - dInfo.time_left[1] * 100 / dInfo.time_limit, 34, 795, 44);
		DRAWRECT(rectpos, 2, &cliprect);
		driver->draw2DRectangleOutline(rectpos, skin::TIMEBAR_2_OUTLINE_VAL);
	}

	if(journeyLpCap > 0) {
		const int lpNow = std::max(0, dInfo.lp[0]);
		int pct = static_cast<int>(lpNow * 100LL / journeyLpCap);
		if(lpNow > 0 && pct == 0)
			pct = 1;
		const auto lpText = epro::format(L"{} ({}%)", dInfo.strLP[0], pct);
		DrawShadowText(numFont, lpText, Resize(330, 11, 629, 29), Resize(0, 1, 2, 0), skin::DUELFIELD_LP_1_VAL, 0xff000000, true, true);
	} else
		DrawShadowText(numFont, dInfo.strLP[0], Resize(330, 11, 629, 29), Resize(0, 1, 2, 0), skin::DUELFIELD_LP_1_VAL, 0xff000000, true, true);
	DrawShadowText(numFont, dInfo.strLP[1], Resize(691, 11, 990, 29), Resize(0, 1, 2, 0), skin::DUELFIELD_LP_2_VAL, 0xff000000, true, true);

	irr::core::recti p1size = Resize(335, 31, 629, 50);
	irr::core::recti p2size = Resize(986, 31, 986, 50);
	{
		int i = 0;
		for (const auto& player : self) {
			if (i++ == dInfo.current_player[0])
				textFont->drawustring(player, p1size, 0xffffffff, false, false, 0);
			else
				textFont->drawustring(player, p1size, 0xff808080, false, false, 0);
			p1size += irr::core::vector2di{ 0, p1size.getHeight() + ResizeY(4) };
		}
		i = 0;
		const auto basecorner = p2size.UpperLeftCorner.X;
		for (const auto& player : oppo) {
			const irr::core::ustring utext(player);
			auto cld = textFont->getDimensionustring(utext);
			p2size.UpperLeftCorner.X = basecorner - cld.Width;
			if (i++ == dInfo.current_player[1])
				textFont->drawustring(utext, p2size, 0xffffffff, false, false, 0);
			else
				textFont->drawustring(utext, p2size, 0xff808080, false, false, 0);
			p2size += irr::core::vector2di{ 0, p2size.getHeight() + ResizeY(4) };
		}
	}
	/*driver->draw2DRectangle(Resize(632, 10, 688, 30), 0x00000000, 0x00000000, 0xffffffff, 0xffffffff);
	driver->draw2DRectangle(Resize(632, 30, 688, 50), 0xffffffff, 0xffffffff, 0x00000000, 0x00000000);*/
	{
		const auto turnBox = Resize(634, 8, 685, 51);
		driver->draw2DRectangle(turnBox, irr::video::SColor(0xeb2a1f12), irr::video::SColor(0xeb2a1f12), irr::video::SColor(0xf2110c08), irr::video::SColor(0xf2110c08));
		driver->draw2DRectangleOutline(turnBox, irr::video::SColor(0xffd6ad54));
		driver->draw2DRectangleOutline(irr::core::recti(turnBox.UpperLeftCorner.X + 1, turnBox.UpperLeftCorner.Y + 1, turnBox.LowerRightCorner.X - 1, turnBox.LowerRightCorner.Y - 1), irr::video::SColor(0x88ffe278));
		if(adFont) {
			const auto lblRc = Resize(635, 10, 684, 22);
			adFont->drawustring(L"TURN", lblRc, irr::video::SColor(0xffd6b978), true, true, &lblRc);
		}
		DrawShadowText(numFont, gDataManager->GetNumString(dInfo.turn), Resize(635, 22, 684, 48), Resize(0, 1, 2, 0), irr::video::SColor(0xffffe680), 0xff000000, true, true);
	}
#undef DRAWRECT
#undef LPCOLOR
#undef SKCOLOR
	}

	ClientCard* pcard;
	const size_t pzones[]{ dInfo.GetPzoneIndex(0), dInfo.GetPzoneIndex(1) };
	for (size_t p = 0; p < 2; ++p) {
		for (size_t i = 0; i < 7; ++i) {
			pcard = dField.mzone[p][i];
			if (pcard && pcard->code != 0 && (p == 0 || (pcard->position & POS_FACEUP)))
				DrawStatus(pcard);
		}
		// Draw pendulum scales
		for (const auto pzone : pzones) {
			pcard = dField.szone[p][pzone];
			if (pcard && (pcard->type & TYPE_PENDULUM) && !pcard->equipTarget)
				DrawPendScale(pcard);
		}
		if (dField.extra[p].size()) {
			const auto str = (dField.extra_p_count[p]) ? epro::format(L"{}({})", dField.extra[p].size(), dField.extra_p_count[p]) : epro::format(L"{}", dField.extra[p].size());
			DrawStackIndicator(str, matManager.getExtra()[p], (p == 1));
		}
		if (dField.deck[p].size())
			DrawStackIndicator(gDataManager->GetNumString(dField.deck[p].size()), matManager.getDeck()[p], (p == 1));
		if (dField.grave[p].size())
			DrawStackIndicator(gDataManager->GetNumString(dField.grave[p].size()), matManager.getGrave()[p], (p == 1));
		if (dField.remove[p].size())
			DrawStackIndicator(gDataManager->GetNumString(dField.remove[p].size()), matManager.getRemove()[p], (p == 1));
	}
}
// The damage, healing or cost over the field: pops in, then fades.
void Game::DrawDamageNumber() {
	if(lpcstring.empty())
		return;
	const bool effects = DuelFx::GetLevel() != DuelFx::OFF;
	const float alpha = effects ? DuelFx::LpFade() : std::clamp(static_cast<int>(lpcalpha), 0, 255) / 255.0f;
	irr::video::SColor color(0xff000000 | lpccolor), edge(0xffffffff);
	if(DuelTheme::Active()) {
		color = DuelTheme::Get((lpccolor & 0xff0000) ? DuelTheme::DAMAGE : (lpccolor & 0xff00) ? DuelTheme::RECOVER : DuelTheme::COST);
		edge = DuelTheme::Get(DuelTheme::DAMAGE_EDGE);
	}
	color.setAlpha(static_cast<irr::u32>(255 * alpha));
	edge.setAlpha(static_cast<irr::u32>(255 * alpha));
	auto rect = lpplayer == 0 ? Resize(400, 470, 920, 520) : Resize(400, 160, 920, 210);
	const float pop = effects ? DuelFx::LpPop() - 1.0f : 0.0f; // the font has one size: it drops in and spreads instead of scaling
	rect -= irr::core::vector2di(0, static_cast<int>(pop * Scale(46)));
	rect += DuelFx::ShakePixels(static_cast<int>(window_size.Height));
	const int o = std::max(1, Scale(2)) + static_cast<int>(pop * Scale(6));
	const irr::core::vector2di around[]{ { -o, -o }, { o, -o }, { -o, o }, { o, o }, { 0, o + o / 2 } };
	for(const auto& d : around)
		lpcFont->drawustring(lpcstring, rect + d, edge, true, true);
	lpcFont->drawustring(lpcstring, rect, color, true, true);
}
// LP plates, names and turn counter of a themed duel screen.
void Game::DrawThemedHud() {
	namespace T = DuelTheme;
	const auto& hud = T::Layout();
	auto fit = [this](const irr::core::recti& r) { return Resize(r.UpperLeftCorner.X, r.UpperLeftCorner.Y, r.LowerRightCorner.X, r.LowerRightCorner.Y); };
	const bool myTurn = (dInfo.turn <= 0) ? dInfo.isFirst : (dInfo.isFirst == ((dInfo.turn % 2) == 1));
	const bool isVi = CampaignMode::GetLanguage() == "vi";
	const int cap = CampaignMode::IsJourneyMode() ? static_cast<int>(CampaignMode::Config().player_lp_cap) : 0;
	for(int p = 0; p < 2; p++) {
		const auto& plate = hud.lp[p];
		const int base = std::max(1, p == 0 && cap > 0 ? cap : (dInfo.startlp_p[p] > 0 ? dInfo.startlp_p[p] : dInfo.startlp));
		const int lp = std::max(0, dInfo.lp[p]);
		// a hit shakes the plate
		const float kick = DuelFx::LpKick(p);
		const irr::core::vector2di shake(static_cast<int>(Scale(7) * kick * kick * std::sin(kick * 34.0f)), static_cast<int>(Scale(3) * kick * kick * std::cos(kick * 27.0f)));
		const bool active = (p == 0) == myTurn;
		const auto idle = p == 0 ? T::LP_MINE : T::LP_FOE, lit = p == 0 ? T::LP_MINE_ON : T::LP_FOE_ON;
		T::Draw(active && T::Has(lit) ? lit : idle, fit(plate.box) + shake);
		const auto bar = fit(plate.bar) + shake;
		T::Draw(T::TRACK, bar);
		auto part = [&](float share) {
			auto r = bar;
			share = std::clamp(share, 0.0f, 1.0f);
			const int w = static_cast<int>(std::lround(bar.getWidth() * share)), h = static_cast<int>(std::lround(bar.getHeight() * share));
			switch(plate.fill) {
			case T::FILL_RIGHT: r.LowerRightCorner.X = r.UpperLeftCorner.X + w; break;
			case T::FILL_LEFT: r.UpperLeftCorner.X = r.LowerRightCorner.X - w; break;
			case T::FILL_UP: r.UpperLeftCorner.Y = r.LowerRightCorner.Y - h; break;
			case T::FILL_DOWN: r.LowerRightCorner.Y = r.UpperLeftCorner.Y + h; break;
			}
			return r;
		};
		const float now = static_cast<float>(lp) / base, before = DuelFx::LpTrail(p, dInfo.lp[p]) / base;
		const auto fill = p == 0 ? T::BAR_MINE : T::BAR_FOE;
		if(before > now) {
			const auto clip = part(before);
			T::Draw(fill, bar, &clip, T::Get(T::TRAIL));
		}
		if(lp > 0) {
			const auto clip = part(std::max(now, 0.02f));
			const bool low = now <= 0.25f;
			const float blink = low ? 0.5f + 0.5f * std::sin(static_cast<float>(device->getTimer()->getTime() % 900) / 900.0f * 6.28318f) : 0.0f;
			T::Draw(fill, bar, &clip, low ? T::Get(T::LOW).getInterpolated(irr::video::SColor(0xffffffff), blink) : irr::video::SColor(0xffffffff));
		}
		const auto textColor = T::Get(p == 0 ? T::LP_MINE_TEXT : T::LP_FOE_TEXT);
		T::DrawFit({ lpFont, numFont, adFont }, dInfo.strLP[p], fit(plate.value) + shake, kick > 0.5f ? T::Get(T::LOW) : textColor, T::Get(T::SHADOW));
		if(plate.sub.getWidth() > 0) {
			int percent = static_cast<int>(lp * 100LL / base);
			if(lp > 0 && percent == 0)
				percent = 1;
			T::DrawFit({ adFont }, epro::format(L"{}%", percent), fit(plate.sub) + shake, T::Get(p == 0 ? T::SUB_MINE : T::SUB_FOE), T::Get(T::SHADOW));
		}
		const auto& names = (p == 0) == dInfo.isTeam1 ? dInfo.selfnames : dInfo.opponames;
		if(!names.empty()) {
			const auto index = std::min<size_t>(dInfo.current_player[p], names.size() - 1);
			T::DrawFit({ textFont, adFont }, names[index], fit(plate.name) + shake, T::Get(p == 0 ? T::NAME_MINE : T::NAME_FOE), T::Get(T::SHADOW));
		}
	}
	T::Draw(T::TURN, fit(hud.turn));
	if(stHintMsg->isVisible() && *stHintMsg->getText()) {
		// the widget only writes the text; its plate follows the length
		const auto r = stHintMsg->getAbsolutePosition();
		const auto dim = textFont->getDimensionustring(stHintMsg->getText());
		const int w = static_cast<int>(dim.Width) / 2 + Scale(18), x = (r.UpperLeftCorner.X + r.LowerRightCorner.X) / 2;
		T::Draw(T::TOAST, { x - w, r.UpperLeftCorner.Y, x + w, r.LowerRightCorner.Y });
	}
	T::DrawFit({ adFont }, isVi ? L"LƯỢT" : L"TURN", fit(hud.turnLabel), T::Get(T::TURN_LABEL));
	T::DrawFit({ titleFont, numFont }, epro::to_wstring(std::max(0, dInfo.turn)), fit(hud.turnValue), T::Get(T::TURN_TEXT));
}
void Game::DrawThemedPhases() {
	namespace T = DuelTheme;
	const auto& hud = T::Layout();
	if(hud.phaseBg.getWidth() > 0)
		T::Draw(T::PHASE_BG, Resize(hud.phaseBg.UpperLeftCorner.X, hud.phaseBg.UpperLeftCorner.Y, hud.phaseBg.LowerRightCorner.X, hud.phaseBg.LowerRightCorner.Y));
	const bool isVi = CampaignMode::GetLanguage() == "vi";
	const bool myTurn = (dInfo.turn <= 0) ? dInfo.isFirst : (dInfo.isFirst == ((dInfo.turn % 2) == 1));
	const bool canShuffle = btnShuffle->isVisible();
	irr::gui::IGUIButton* buttons[6]{ canShuffle ? btnShuffle : btnDP, btnSP, btnM1, btnBP, btnM2, btnEP };
	static constexpr const wchar_t* codes[6]{ L"DP", L"SP", L"M1", L"BP", L"M2", L"EP" };
	static constexpr const wchar_t* captions[2][6]{
		{ L"Draw", L"Standby", L"Main 1", L"Battle", L"Main 2", L"End" },
		{ L"Rút", L"Chờ", L"Chính 1", L"Chiến đấu", L"Chính 2", L"Kết thúc" },
	};
	const bool lowSlots = buttons[0]->getAbsolutePosition().getHeight() < Scale(34);
	for(int i = 0; i < 6; i++) {
		auto* b = buttons[i];
		const bool shuffle = i == 0 && canShuffle;
		const bool visible = b->isVisible();
		const bool current = visible && !shuffle && !b->isEnabled();
		const bool usable = visible && (shuffle || b->isEnabled());
		T::Frame frame;
		T::Color color;
		if(current) {
			frame = myTurn ? T::PHASE_ON : T::PHASE_FOE_ON;
			color = myTurn ? T::PHASE_ON_TEXT : T::PHASE_FOE_ON_TEXT;
		} else if(usable) {
			frame = myTurn ? T::PHASE : T::PHASE_FOE;
			color = myTurn ? T::PHASE_TEXT : T::PHASE_FOE_TEXT;
		} else {
			frame = T::PHASE_OFF;
			color = T::PHASE_OFF_TEXT;
		}
		const auto r = T::DrawButton(frame, b->getAbsolutePosition(), b, usable && b->isPressed());
		if(shuffle)
			T::DrawFit({ textFont, adFont }, isVi ? L"Trộn bài" : L"Shuffle", r, T::Get(color));
		else if(hud.phaseCaption && !lowSlots) {
			const int split = r.UpperLeftCorner.Y + r.getHeight() * 58 / 100;
			T::DrawFit({ titleFont }, codes[i], { r.UpperLeftCorner.X, r.UpperLeftCorner.Y, r.LowerRightCorner.X, split }, T::Get(color));
			T::DrawFit({ adFont }, captions[isVi][i], { r.UpperLeftCorner.X, split - Scale(3), r.LowerRightCorner.X, r.LowerRightCorner.Y - Scale(2) }, T::Get(color));
		} else
			T::DrawFit({ titleFont, textFont }, codes[i], r, T::Get(color));
	}
}
// C, B, A, S: the colour of a modifier's or sigil's tier
static irr::video::SColor TierColor(int tier) {
	static constexpr DuelTheme::Color ids[4]{ DuelTheme::TIER_C, DuelTheme::TIER_B, DuelTheme::TIER_A, DuelTheme::TIER_S };
	return DuelTheme::Get(ids[std::clamp(tier, 0, 3)]);
}
// a button of the classic screen sinks under the finger
static irr::core::recti Pressed(const irr::core::recti& r, irr::gui::IGUIButton* button, int depth) {
	const int in = static_cast<int>(std::lround(DuelFx::Press(button, button->isEnabled() && button->isPressed()) * depth));
	return { r.UpperLeftCorner.X + in, r.UpperLeftCorner.Y + in, r.LowerRightCorner.X - in, r.LowerRightCorner.Y - in };
}
/*
Draws the stats of a card based on its relative position
*/
void Game::DrawStatus(ClientCard* pcard) {
	auto getcoords = [collisionmanager=device->getSceneManager()->getSceneCollisionManager()](const irr::core::vector3df& pos3d) {
		return collisionmanager->getScreenCoordinatesFrom3DPosition(pos3d);
	};
	int x1, y1, x2, y2;
	if (pcard->controler == 0) {
		auto coords = getcoords({ pcard->curPos.X, (0.39f + pcard->curPos.Y), pcard->curPos.Z });
		x1 = coords.X;
		y1 = coords.Y;
		coords = getcoords({ (pcard->curPos.X - 0.48f), (pcard->curPos.Y - 0.66f), pcard->curPos.Z });
		x2 = coords.X;
		y2 = coords.Y;
	} else {
		auto coords = getcoords({ pcard->curPos.X, (pcard->curPos.Y - 0.66f), pcard->curPos.Z });
		x1 = coords.X;
		y1 = coords.Y;
		coords = getcoords({ (pcard->curPos.X - 0.48f), (0.39f + pcard->curPos.Y), pcard->curPos.Z });
		x2 = coords.X;
		y2 = coords.Y;
	}

	auto GetAtkColor = [&pcard] {
		if(pcard->attack > pcard->base_attack)
			return skin::DUELFIELD_HIGHER_CARD_ATK_VAL;
		if(pcard->attack < pcard->base_attack)
			return skin::DUELFIELD_LOWER_CARD_ATK_VAL;
		return skin::DUELFIELD_UNCHANGED_CARD_ATK_VAL;
	};

	auto GetDefColor = [&pcard] {
		if(pcard->defense > pcard->base_defense)
			return skin::DUELFIELD_HIGHER_CARD_DEF_VAL;
		if(pcard->defense < pcard->base_defense)
			return skin::DUELFIELD_LOWER_CARD_DEF_VAL;
		return skin::DUELFIELD_UNCHANGED_CARD_DEF_VAL;
	};

	auto GetLevelColor = [&pcard] {
		if(pcard->type & TYPE_TUNER)
			return skin::DUELFIELD_CARD_TUNER_LEVEL_VAL;
		return skin::DUELFIELD_CARD_LEVEL_VAL;
	};

	const auto atk = adFont->getDimensionustring(pcard->atkstring);

	const auto slash = adFont->getDimensionustring(L"/");
	const auto half_slash_width = static_cast<int>(std::floor(slash.Width / 2));

	if(DuelTheme::Active()) {
		// a dark plate under the numbers: readable on any mat and any picture
		const auto plate = [&](int left, int top, int right, int height) {
			const irr::core::recti r(left - Scale(3), top - Scale(1), right + Scale(4), top + height + Scale(2));
			driver->draw2DRectangle(irr::video::SColor(0xd80c0d14), r);
			driver->draw2DRectangleOutline(r, DuelTheme::Get(DuelTheme::LINE, 0.75f));
		};
		const int h = static_cast<int>(atk.Height);
		if(pcard->type & TYPE_LINK)
			plate(x1 - atk.Width / 2, y1, x1 + atk.Width / 2, h);
		else
			plate(x1 - half_slash_width - atk.Width - slash.Width, y1, x1 + half_slash_width + slash.Width + adFont->getDimensionustring(pcard->defstring).Width, h);
		if(pcard->level != 0 && pcard->rank == 0)
			plate(x2, y2, x2 + adFont->getDimensionustring(pcard->lvstring).Width, h);
	}

	const auto padding_1111 = Resize(1, 1, 1, 1);
	const auto padding_1011 = Resize(1, 0, 1, 1);

	if(pcard->type & TYPE_LINK) {
		DrawShadowText(adFont, pcard->atkstring, irr::core::recti(x1 - std::floor(atk.Width / 2), y1, x1 + std::floor(atk.Width / 2), y1 + 1),
					   padding_1111, GetAtkColor(), 0xff000000, true);
	} else {
		DrawShadowText(adFont, L"/", irr::core::recti(x1 - half_slash_width, y1, x1 + half_slash_width, y1 + 1), padding_1111, 0xffffffff, 0xff000000, true);
		DrawShadowText(adFont, pcard->atkstring, irr::core::recti(x1 - half_slash_width - atk.Width - slash.Width, y1, x1 - half_slash_width, y1 + 1),
					   padding_1111, GetAtkColor(), 0xff000000);
		DrawShadowText(adFont, pcard->defstring, irr::core::recti(x1 + half_slash_width + slash.Width, y1, x1 - half_slash_width, y1 + 1),
					   padding_1111, GetDefColor(), 0xff000000);
	}

	if (pcard->level != 0 && pcard->rank != 0) {
		DrawShadowText(adFont, L"/", irr::core::recti(x2 - half_slash_width, y2, x2 + half_slash_width, y2 + 1), padding_1111, 0xffffffff, 0xff000000, true);
		DrawShadowText(adFont, pcard->lvstring, irr::core::recti(x2 - half_slash_width - atk.Width - slash.Width, y2, x2 - half_slash_width, y2 + 1),
					   padding_1111, GetLevelColor(), 0xff000000);
		DrawShadowText(adFont, pcard->rkstring, irr::core::recti(x2 + half_slash_width + slash.Width, y2, x2 - half_slash_width, y2 + 1),
					   padding_1111, skin::DUELFIELD_CARD_RANK_VAL, 0xff000000);
	}
	else if (pcard->rank != 0)
		DrawShadowText(adFont, pcard->rkstring, irr::core::recti(x2, y2, x2 + 1, y2 + 1), padding_1011, skin::DUELFIELD_CARD_RANK_VAL, 0xff000000);
	else if (pcard->level != 0)
		DrawShadowText(adFont, pcard->lvstring, irr::core::recti(x2, y2, x2 + 1, y2 + 1), padding_1011, GetLevelColor(), 0xff000000);
	else if (pcard->link != 0)
		DrawShadowText(adFont, pcard->linkstring, irr::core::recti(x2, y2, x2 + 1, y2 + 1), padding_1011, skin::DUELFIELD_CARD_LINK_VAL, 0xff000000);
}
/*
Draws the pendulum scale value of a card in the pendulum zone based on its relative position
*/
void Game::DrawPendScale(ClientCard* pcard) {
	int swap = (pcard->sequence > 1 && pcard->sequence != 6) ? 1 : 0;
	float x0, y0, reverse = (pcard->controler == 0) ? 1.0f : -1.0f;
	std::wstring scale;
	if (swap) {
		x0 = pcard->curPos.X - 0.35f * reverse;
		scale = pcard->rscstring;
	} else {
		x0 = pcard->curPos.X + 0.35f * reverse;
		scale = pcard->lscstring;
	}
	if (pcard->controler == 0) {
		swap = 1 - swap;
		y0 = pcard->curPos.Y - 0.56f;
	} else
		y0 = pcard->curPos.Y + 0.29f;
	auto coords = device->getSceneManager()->getSceneCollisionManager()->getScreenCoordinatesFrom3DPosition({ x0, y0, pcard->curPos.Z });
	DrawShadowText(adFont, scale, irr::core::recti(coords.X - (12 * swap), coords.Y, coords.X + (12 * (1 - swap)), coords.Y - 800),
				   Resize(1, 1, 1, 1), skin::DUELFIELD_CARD_PSCALE_VAL, 0xff000000, true);
}
/*
Draws the text in the middle of the bottom side of the zone
*/
void Game::DrawStackIndicator(epro::wstringview text, const Materials::QuadVertex v, bool opponent) {
	const irr::core::ustring utext(text);
	const auto dim = textFont->getDimensionustring(utext) / 2;
	//int width = dim.Width / 2, height = dim.Height / 2;
	float x0 = (v[0].Pos.X + v[1].Pos.X) / 2.0f;
	float y0 = (opponent) ? v[0].Pos.Y : v[2].Pos.Y;
	auto coords = device->getSceneManager()->getSceneCollisionManager()->getScreenCoordinatesFrom3DPosition({ x0, y0, 0 });
	DrawShadowText(numFont, utext, irr::core::recti(coords.X - dim.Width, coords.Y - dim.Height, coords.X + dim.Width, coords.Y + dim.Height),
				   Resize(0, 1, 0, 1), DuelTheme::Active() ? DuelTheme::Get(DuelTheme::COUNT) : irr::video::SColor(skin::DUELFIELD_STACK_VAL),
				   DuelTheme::Active() ? DuelTheme::Get(DuelTheme::COUNT_EDGE) : irr::video::SColor(0xff000000));
}
// the replay controls under the card panel: turn the field, one step back, play or pause, one step on, leave
void Game::DrawReplayBar() {
	const bool isVi = CampaignMode::GetLanguage() == "vi";
	const bool themed = DuelTheme::Active();
	const bool paused = btnReplayStart->isVisible();
	env->getRootGUIElement()->bringToFront(wReplayControl); // a tap on the card panel raises its window
	const struct {
		irr::gui::IGUIButton* button;
		const wchar_t* text;
		DuelTheme::Frame frame;
		DuelTheme::Color color;
	} items[5]{
		{ btnReplaySwap, isVi ? L"Đổi bên" : L"Swap", DuelTheme::BTN, DuelTheme::BTN_TEXT },
		{ btnReplayUndo, isVi ? L"Lùi" : L"Back", DuelTheme::BTN, DuelTheme::BTN_TEXT },
		{ paused ? btnReplayStart : btnReplayPause, paused ? (isVi ? L"Phát" : L"Play") : (isVi ? L"Dừng" : L"Pause"), DuelTheme::BTN_PRIMARY, DuelTheme::PRIMARY_TEXT },
		{ btnReplayStep, isVi ? L"Tiến" : L"Step", DuelTheme::BTN, DuelTheme::BTN_TEXT },
		{ btnReplayExit, isVi ? L"Thoát" : L"Exit", DuelTheme::BTN_DANGER, DuelTheme::DANGER_TEXT },
	};
	for(int i = 0; i < 5; ++i) {
		const auto& item = items[i];
		const bool usable = item.button->isVisible(); // the steps only work while paused
		auto r = item.button->getAbsolutePosition();
		auto color = DuelTheme::Get(item.color);
		if(themed)
			r = DuelTheme::DrawButton(usable ? item.frame : DuelTheme::BTN_OFF, r, item.button, usable && item.button->isPressed());
		else {
			r = Pressed(r, item.button, Scale(2));
			const bool gold = i == 2, red = i == 4;
			const irr::video::SColor top(gold ? 0xffe8bc4e : red ? 0xff7a1c26 : 0xff302418), low(gold ? 0xff9c6e18 : red ? 0xff3c0c12 : 0xff16110b);
			driver->draw2DRectangle(r, top, top, low, low);
			driver->draw2DRectangleOutline(r, irr::video::SColor(gold ? 0xfffff2a8 : red ? 0xffde5c64 : 0xffa67e30));
		}
		if(!usable)
			color = DuelTheme::Get(DuelTheme::MUTED, 0.45f);
		const int cx = r.getCenter().X, cy = r.UpperLeftCorner.Y + r.getHeight() * 36 / 100;
		const int s = std::max(4, Scale(8)), t = std::max(2, Scale(3)); // half a glyph, a stroke
		auto box = [&](int x1, int y1, int x2, int y2) { driver->draw2DRectangle(color, irr::core::recti(cx + x1, cy + y1, cx + x2, cy + y2)); };
		auto arrow = [&](int x, int dir) { // a triangle from x, 2s long less a stroke, pointing along dir
			const int len = 2 * s - t;
			for(int k = 0; k < len; ++k) {
				const int half = std::max(1, s * (len - k) / len);
				box(x + (dir > 0 ? k : -k - 1), -half, x + (dir > 0 ? k + 1 : -k), half);
			}
		};
		if(i == 0) { // up on the left, down on the right
			for(int k = 0; k < s; ++k) {
				const int half = 1 + k * (s - 1) / (2 * s);
				box(-s / 2 - 1 - half, -s + k, -s / 2 - 1 + half, -s + k + 1);
				box(s / 2 + 1 - half, s - k - 1, s / 2 + 1 + half, s - k);
			}
			box(-s / 2 - 1 - t / 2, 0, -s / 2 - 1 - t / 2 + t, s);
			box(s / 2 + 1 - t / 2, -s, s / 2 + 1 - t / 2 + t, 0);
		} else if(i == 1) {
			box(-s, -s, -s + t, s);
			arrow(s, -1);
		} else if(i == 2) {
			if(paused)
				arrow(-s + t, 1);
			else {
				box(-s + t, -s, -t / 2, s);
				box(t / 2 + 1, -s, s - t + 1, s);
			}
		} else if(i == 3) {
			arrow(-s, 1);
			box(s - t, -s, s, s);
		} else {
			for(int k = -s; k < s; ++k) {
				box(k - t / 2, k, k - t / 2 + t, k + 1);
				box(-k - t / 2, k, -k - t / 2 + t, k + 1);
			}
		}
		DuelTheme::DrawFit({ adFont }, item.text, { r.UpperLeftCorner.X, r.UpperLeftCorner.Y + r.getHeight() * 62 / 100, r.LowerRightCorner.X, r.LowerRightCorner.Y - Scale(3) }, color);
	}
}
void Game::DrawGUI() {
	if(imageLoading.size()) {
		for(auto mit = imageLoading.begin(); mit != imageLoading.end();) {
			int check = 0;
			mit->first->setImage(imageManager.GetTextureCard(mit->second, imgType::ART, false, false, &check));
			if(check != 2)
				mit = imageLoading.erase(mit);
			else
				++mit;
		}
	}
	imageManager.RefreshCachedTextures();
	for(auto fit = fadingList.begin(); fit != fadingList.end();) {
		auto fthis = fit;
		FadingUnit& fu = *fthis;
		if(fu.fadingFrame != 0.0f) {
			fit++;
			float movetime = std::min(fu.fadingFrame, (float)delta_time);
			fu.guiFading->setVisible(true);
			if(fu.isFadein) {
				if(fu.fadingFrame > (int)(5.0f * 1000.0f / 60.0f)) {
					fu.fadingUL.X -= fu.fadingDest.X * movetime;
					fu.fadingLR.X += fu.fadingDest.X * movetime;
					fu.fadingFrame -= movetime;
					if(!fu.fadingFrame)
						fu.fadingFrame += 0.0001f;
					fu.guiFading->setRelativePosition(irr::core::recti(fu.fadingUL, fu.fadingLR));
				} else {
					fu.fadingUL.Y -= fu.fadingDest.Y * movetime;
					fu.fadingLR.Y += fu.fadingDest.Y * movetime;
					fu.fadingFrame -= movetime;
					if(!fu.fadingFrame) {
						fu.guiFading->setRelativePosition(fu.fadingSize);
						if(fu.guiFading == wPosSelect) {
							btnPSAU->setDrawImage(true);
							btnPSAD->setDrawImage(true);
							btnPSDU->setDrawImage(true);
							btnPSDD->setDrawImage(true);
						}
						if(fu.guiFading == wCardSelect) {
							for(int i = 0; i < 5; ++i)
								btnCardSelect[i]->setDrawImage(true);
						}
						if(fu.guiFading == wCardDisplay) {
							for(int i = 0; i < 5; ++i)
								btnCardDisplay[i]->setDrawImage(true);
						}
					} else
						fu.guiFading->setRelativePosition(irr::core::recti(fu.fadingUL, fu.fadingLR));
				}
			} else {
				if(fu.fadingFrame > (5.0f * 1000.0f / 60.0f)) {
					fu.fadingUL.Y += fu.fadingDest.Y * movetime;
					fu.fadingLR.Y -= fu.fadingDest.Y * movetime;
					fu.fadingFrame -= movetime;
					if(!fu.fadingFrame)
						fu.fadingFrame += 0.0001f;
					fu.guiFading->setRelativePosition(irr::core::recti(fu.fadingUL, fu.fadingLR));
				} else {
					fu.fadingUL.X += fu.fadingDest.X * movetime;
					fu.fadingLR.X -= fu.fadingDest.X * movetime;
					fu.fadingFrame -= movetime;
					if(!fu.fadingFrame) {
						fu.guiFading->setVisible(false);
						fu.guiFading->setRelativePosition(fu.fadingSize);
						if(fu.guiFading == wPosSelect) {
							btnPSAU->setDrawImage(true);
							btnPSAD->setDrawImage(true);
							btnPSDU->setDrawImage(true);
							btnPSDD->setDrawImage(true);
						}
						if(fu.guiFading == wCardSelect) {
							for(int i = 0; i < 5; ++i)
								btnCardSelect[i]->setDrawImage(true);
						}
						if(fu.guiFading == wCardDisplay) {
							for(int i = 0; i < 5; ++i)
								btnCardDisplay[i]->setDrawImage(true);
						}
					} else
						fu.guiFading->setRelativePosition(irr::core::recti(fu.fadingUL, fu.fadingLR));
				}
				if(fu.signalAction && !fu.fadingFrame) {
					DuelClient::SendResponse();
					fu.signalAction = false;
				}
			}
		} else if(fu.autoFadeoutFrame) {
			fit++;
			uint32_t movetime = std::min<uint32_t>(delta_time, fu.autoFadeoutFrame);
			fu.autoFadeoutFrame -= movetime;
			fu.guiFading->setEnabled(fu.wasEnabled);
			if(!fu.autoFadeoutFrame)
				HideElement(fu.guiFading);
		} else {
			fu.guiFading->setEnabled(fu.wasEnabled);
			if(fu.wasEnabled){
				const auto prevfocused = env->getFocus();
				env->setFocus(fu.guiFading);
				if(prevfocused && (prevfocused->getType() == irr::gui::EGUIET_EDIT_BOX))
					env->setFocus(prevfocused);
			}
			fu.guiFading->setRelativePosition(fu.fadingSize);
			fit = fadingList.erase(fthis);
		}
	}
	env->drawAll();
	journeyEnvVisible = false;
	const bool themed = DuelTheme::Active();
	if((CampaignMode::IsActive() || CampaignMode::IsReplayOnly()) && dInfo.isInDuel && wInfos && wInfos->isVisible() && wInfos->getActiveTab() == 0 && cardInfoBg) {
		const auto cardRect = cardInfoBg->getAbsolutePosition();
		const bool isVi = CampaignMode::GetLanguage() == "vi";
		const auto& ruleCfg = CampaignMode::Config();
		if(showingcard == 0 && CampaignMode::IsJourneyMode() && textFont
			&& (!ruleCfg.player_rule_cards.empty() || !ruleCfg.bot_rule_cards.empty())) {
			// Goat Pro Journey: while no card is selected the panel lists both sides' sigils.
			if(themed)
				DuelTheme::Draw(DuelTheme::PANEL, cardRect);
			else {
				driver->draw2DRectangle(cardRect, irr::video::SColor(0xf41d1711), irr::video::SColor(0xf41d1711), irr::video::SColor(0xf80c0907), irr::video::SColor(0xf80c0907));
				driver->draw2DRectangleOutline(cardRect, irr::video::SColor(0xffa67e30));
			}
			const int left = cardRect.UpperLeftCorner.X + Scale(10);
			const int right = cardRect.LowerRightCorner.X - Scale(10) - Scale(8); // the scroll bar sits right of the text
			const irr::core::recti view(cardRect.UpperLeftCorner.X, cardRect.UpperLeftCorner.Y + Scale(6),
				cardRect.LowerRightCorner.X, cardRect.LowerRightCorner.Y - Scale(6));
			const int lineH = static_cast<int>(textFont->getDimensionustring(L"Ag").Height) + Scale(1);
			// laid out twice: once to measure, once to draw at the scroll position
			bool drawing = false;
			int y = 0;
			auto put = [&](const std::wstring& text, irr::video::SColor color, int indent) {
				if(text.empty())
					return;
				if(drawing && y + lineH > view.UpperLeftCorner.Y && y < view.LowerRightCorner.Y) {
					const irr::core::recti rc(left + indent, y, right, y + lineH);
					textFont->drawustring(text, rc, color, false, true, &view);
				}
				y += lineH;
			};
			auto wrap = [&](const std::wstring& text, irr::video::SColor color, int indent) {
				std::wstring current;
				for(size_t pos = 0; pos < text.size();) {
					size_t end = text.find(L' ', pos);
					if(end == std::wstring::npos)
						end = text.size();
					const auto word = text.substr(pos, end - pos);
					const auto next = current.empty() ? word : current + L" " + word;
					if(!current.empty() && static_cast<int>(textFont->getDimensionustring(next.c_str()).Width) > right - left - indent) {
						put(current, color, indent);
						current = word;
					} else
						current = next;
					pos = end + 1;
				}
				put(current, color, indent);
			};
			auto section = [&](const wchar_t* title, irr::video::SColor titleColor, const std::vector<uint32_t>& codes) {
				if(codes.empty())
					return;
				put(title, titleColor, 0);
				for(const auto code : codes) {
					std::wstring name{ gDataManager->GetName(code) };
					std::wstring desc{ gDataManager->GetText(code) };
					// the text starts with U+E000 + rarity tier (0..3), like modifier lines
					auto color = TierColor(0);
					if(!desc.empty() && desc[0] >= 0xE000 && desc[0] <= 0xE003) {
						color = TierColor(desc[0] - 0xE000);
						desc.erase(0, 1);
					}
					wrap(name, color, Scale(4));
					wrap(desc, DuelTheme::Get(DuelTheme::MUTED), Scale(14));
				}
				y += Scale(6);
			};
			auto layout = [&] {
				section(isVi ? L"ẤN KÝ CỦA BẠN" : L"YOUR SIGILS", DuelTheme::Get(DuelTheme::MINE), ruleCfg.player_rule_cards);
				section(isVi ? L"ẤN KÝ CỦA ĐỊCH" : L"ENEMY SIGILS", DuelTheme::Get(DuelTheme::FOE), ruleCfg.bot_rule_cards);
			};
			const int top = cardRect.UpperLeftCorner.Y + Scale(8);
			y = top;
			layout();
			// longer than the panel: the player scrolls it (bar, wheel or drag; event_handler.cpp)
			const int over = y - Scale(6) - view.LowerRightCorner.Y;
			journeyEnvMax = std::max(0, over);
			journeyEnvScroll = std::clamp(journeyEnvScroll, 0, journeyEnvMax);
			journeyEnvLine = lineH;
			journeyEnvRect = view;
			journeyEnvVisible = true;
			drawing = true;
			y = top - journeyEnvScroll;
			layout();
			journeyEnvThumb = irr::core::recti();
			journeyEnvTrack = irr::core::recti();
			if(journeyEnvMax > 0) {
				journeyEnvTrack = irr::core::recti(cardRect.LowerRightCorner.X - Scale(12), view.UpperLeftCorner.Y + Scale(2),
					cardRect.LowerRightCorner.X - Scale(4), view.LowerRightCorner.Y - Scale(2));
				const int trackH = journeyEnvTrack.getHeight();
				const int contentH = journeyEnvMax + view.getHeight();
				const int thumbH = std::clamp(trackH * view.getHeight() / std::max(1, contentH), std::min(trackH, Scale(24)), trackH);
				const int thumbY = journeyEnvTrack.UpperLeftCorner.Y + (trackH - thumbH) * journeyEnvScroll / journeyEnvMax;
				journeyEnvThumb = irr::core::recti(journeyEnvTrack.UpperLeftCorner.X, thumbY, journeyEnvTrack.LowerRightCorner.X, thumbY + thumbH);
				const auto line = DuelTheme::Get(DuelTheme::LINE);
				driver->draw2DRectangle(irr::video::SColor(themed ? 0x30000000 : 0x90000000), journeyEnvTrack);
				driver->draw2DRectangleOutline(journeyEnvTrack, DuelTheme::Get(DuelTheme::LINE, 0.4f));
				driver->draw2DRectangle(journeyEnvDrag == 2 ? line.getInterpolated(irr::video::SColor(0xffffffff), 0.6f) : line, journeyEnvThumb);
			}
		} else if(showingcard == 0 && themed) {
			DuelTheme::Draw(DuelTheme::PANEL, cardRect);
			const int cx = (cardRect.UpperLeftCorner.X + cardRect.LowerRightCorner.X) / 2, cy = (cardRect.UpperLeftCorner.Y + cardRect.LowerRightCorner.Y) / 2;
			const int logo = Scale(84);
			DuelTheme::Draw(DuelTheme::LOGO, { cx - logo, cy - Scale(40) - logo * 2, cx + logo, cy - Scale(40) });
			DuelTheme::DrawFit({ titleFont, guiFont }, L"Classic Goat Pro", { cardRect.UpperLeftCorner.X + Scale(12), cy - Scale(28), cardRect.LowerRightCorner.X - Scale(12), cy }, DuelTheme::Get(DuelTheme::BODY));
			DuelTheme::DrawFit({ textFont, adFont }, isVi ? L"Chạm một lá bài để xem chi tiết" : L"Tap a card to see its details", { cardRect.UpperLeftCorner.X + Scale(10), cy + Scale(4), cardRect.LowerRightCorner.X - Scale(10), cy + Scale(34) }, DuelTheme::Get(DuelTheme::MUTED));
		} else if(showingcard == 0) {
			// Idle Stone Tablet when no card is selected (replaces plain black void)
			driver->draw2DRectangle(cardRect, irr::video::SColor(0xec1d1711), irr::video::SColor(0xec1d1711), irr::video::SColor(0xf40c0907), irr::video::SColor(0xf40c0907));
			driver->draw2DRectangleOutline(cardRect, irr::video::SColor(0xffa67e30));
			driver->draw2DRectangleOutline(irr::core::recti(cardRect.UpperLeftCorner.X + 2, cardRect.UpperLeftCorner.Y + 2, cardRect.LowerRightCorner.X - 2, cardRect.LowerRightCorner.Y - 2), irr::video::SColor(0x66e6bd64));
			const int cy = (cardRect.UpperLeftCorner.Y + cardRect.LowerRightCorner.Y) / 2;
			if(guiFont) {
				const irr::core::recti tRc(cardRect.UpperLeftCorner.X + Scale(10), cy - Scale(28), cardRect.LowerRightCorner.X - Scale(10), cy);
				guiFont->drawustring(L"CLASSIC GOAT PRO", tRc, irr::video::SColor(0xffe6c068), true, true, &tRc);
			}
			if(textFont) {
				const irr::core::recti hRc(cardRect.UpperLeftCorner.X + Scale(14), cy + Scale(4), cardRect.LowerRightCorner.X - Scale(14), cy + Scale(44));
				textFont->drawustring(isVi ? L"Chạm 1 lá bài để xem chi tiết" : L"Tap a card to inspect details", hRc, irr::video::SColor(0xb8d4c4a8), true, true, &hRc);
			}
		} else {
			// Full Lobby-Style Framed CardDetailPanel
			auto cd = gDataManager->GetCardData(showingcard);
			irr::video::SColor bgTop(0xf29c7b38), bgBot(0xf5382a0e), borderCol(0xfff2d388), headerBg(0xc4261c08), innerBorder(0x99f2d388), titleCol(0xfffff2cc), effectBg(0xdc181206);
			if(showingcard == 10000000) {
				bgTop = 0xf2254f91; bgBot = 0xf50c1933; borderCol = 0xff7bb5ff; headerBg = 0xc40a162e; innerBorder = 0x9982b9ff; titleCol = 0xffe0f0ff; effectBg = 0xdc081022;
			} else if(showingcard == 10000010) {
				bgTop = 0xf29e741c; bgBot = 0xf5362405; borderCol = 0xffffe078; headerBg = 0xc4261a04; innerBorder = 0x99ffe078; titleCol = 0xfffff4c2; effectBg = 0xdc181004;
			} else if(showingcard == 10000020) {
				bgTop = 0xf28f2222; bgBot = 0xf52e0808; borderCol = 0xffff8a8a; headerBg = 0xc4260808; innerBorder = 0x99ff8a8a; titleCol = 0xffffe0e0; effectBg = 0xdc180606;
			} else if(cd) {
				if(cd->type & TYPE_SPELL) {
					bgTop = 0xf2166e5b; bgBot = 0xf5082922; borderCol = 0xff4fd9b8; headerBg = 0xc406221c; innerBorder = 0x9956e0be; titleCol = 0xffcafff2; effectBg = 0xdc061814;
				} else if(cd->type & TYPE_TRAP) {
					bgTop = 0xf287265c; bgBot = 0xf5330b22; borderCol = 0xffee7cbd; headerBg = 0xc428081b; innerBorder = 0x99ee7cbd; titleCol = 0xffffd6ee; effectBg = 0xdc1c0612;
				} else if(cd->type & TYPE_FUSION) {
					bgTop = 0xf2683b87; bgBot = 0xf5241133; borderCol = 0xffc792f2; headerBg = 0xc41c0c2a; innerBorder = 0x99c792f2; titleCol = 0xfff0dcff; effectBg = 0xdc140a1e;
				} else if(cd->type & TYPE_RITUAL) {
					bgTop = 0xf2325b99; bgBot = 0xf510213b; borderCol = 0xff84baff; headerBg = 0xc40c182e; innerBorder = 0x9984baff; titleCol = 0xffdbeeff; effectBg = 0xdc0a1222;
				} else if(cd->type & TYPE_EFFECT) {
					bgTop = 0xf28f4e22; bgBot = 0xf5331908; borderCol = 0xffeba66a; headerBg = 0xc4261206; innerBorder = 0x99eba66a; titleCol = 0xffffe7cc; effectBg = 0xdc180c05;
				}
			}

			if(themed) {
				borderCol = innerBorder = DuelTheme::Get(DuelTheme::LINE);
				titleCol = DuelTheme::Get(DuelTheme::TITLE_TEXT);
				DuelTheme::Draw(DuelTheme::CARD, cardRect);
			} else // Outer gradient card frame
				driver->draw2DRectangle(cardRect, bgTop, bgTop, bgBot, bgBot);
			auto kindTint = DuelTheme::Get(DuelTheme::TINT_NORMAL);
			if(cd) {
				kindTint = DuelTheme::Get((cd->type & TYPE_SPELL) ? DuelTheme::TINT_SPELL : (cd->type & TYPE_TRAP) ? DuelTheme::TINT_TRAP : (cd->type & TYPE_FUSION) ? DuelTheme::TINT_FUSION
					: (cd->type & TYPE_RITUAL) ? DuelTheme::TINT_RITUAL : (cd->type & TYPE_EFFECT) ? DuelTheme::TINT_EFFECT : DuelTheme::TINT_NORMAL);
			}
			// a framed area of the panel: the theme's picture or the classic flat box
			auto area = [&](DuelTheme::Frame frame, const irr::core::recti& rc, irr::video::SColor fill) {
				if(themed)
					DuelTheme::Draw(frame, rc);
				else {
					driver->draw2DRectangle(fill, rc);
					driver->draw2DRectangleOutline(rc, innerBorder);
				}
			};

			// Journey mode disables gacha rarity shimmer/badges and instead glows modified cards by modifier tier.
			const bool isJourney = CampaignMode::IsJourneyMode();
			const uint8_t tier = isJourney ? 0 : CampaignMode::GetCardTier(showingcard);
			const irr::u32 nowMs = device->getTimer()->getTime();
			irr::video::SColor tierCol(255, 138, 130, 118);
			const wchar_t* tierLbl = L"C";
			switch(tier) {
			case 1: tierCol.set(255, 92, 184, 255); tierLbl = L"B"; break;
			case 2: tierCol.set(255, 208, 130, 255); tierLbl = L"A"; break;
			case 3: tierCol.set(255, 255, 224, 102); tierLbl = L"S"; break;
			case 4: tierCol.set(255, 255, 107, 152); tierLbl = L"SS"; break;
			case 5: {
				const float a = static_cast<float>(nowMs % 2400) / 2400.0f * 6.28318f;
				tierCol.set(255, static_cast<irr::u32>(175 + 80 * std::sin(a)), static_cast<irr::u32>(175 + 80 * std::sin(a + 2.094f)), static_cast<irr::u32>(175 + 80 * std::sin(a + 4.188f)));
				tierLbl = L"SSS";
				break;
			}
			default: break;
			}
			int8_t journeyModTier = -1;
			irr::video::SColor journeyGlowCol(borderCol);
			if(isJourney && !cardInfoMods.empty()) {
				for(const auto& m : cardInfoMods) {
					if(static_cast<int8_t>(m.first) > journeyModTier)
						journeyModTier = static_cast<int8_t>(std::min<uint8_t>(m.first, 3));
				}
				switch(journeyModTier) {
				case 0: journeyGlowCol.set(255, 210, 224, 240); break;
				case 1: journeyGlowCol.set(255, 92, 184, 255); break;
				case 2: journeyGlowCol.set(255, 208, 130, 255); break;
				case 3: journeyGlowCol.set(255, 255, 224, 102); break;
				default: break;
				}
			}
			const bool showSweep = isJourney ? (journeyModTier >= 0) : (tier >= 1);
			if(showSweep) {
				const irr::video::SColor& sweepBase = isJourney ? journeyGlowCol : tierCol;
				const irr::u32 period = isJourney ? 3200u : (tier >= 5 ? 2800u : (tier == 4 ? 3200u : (tier == 3 ? 3600u : 4600u)));
				const float bw = 0.2f;
				const float centre = -bw + (1.0f + 2.0f * bw) * (static_cast<float>(nowMs % period) / static_cast<float>(period));
				const float aMax = isJourney
					? (journeyModTier == 3 ? 40.0f : (journeyModTier == 2 ? 32.0f : (journeyModTier == 1 ? 26.0f : 18.0f)))
					: ((tier >= 5) ? 52.0f : (tier == 4 ? 46.0f : (tier == 3 ? 40.0f : (tier == 2 ? 28.0f : 18.0f))));
				const bool rainbow = !isJourney && tier >= 5;
				const float tms = static_cast<float>(nowMs);
				FoilCells(cardRect, 10, Scale(7), centre, bw, 0.0f,
					[&](const irr::core::recti& cell, const float* uu, const float* a, float, float, float, float) {
						irr::video::SColor c[4];
						for(int k = 0; k < 4; k++) {
							const irr::video::SColor base = rainbow ? FoilHue(uu[k] * 5.0f + tms / 900.0f, 255) : sweepBase;
							c[k] = irr::video::SColor(static_cast<irr::u32>(aMax * a[k]), base.getRed(), base.getGreen(), base.getBlue());
						}
						driver->draw2DRectangle(cell, c[0], c[1], c[2], c[3]);
					});
				// SS / SSS: a very faint etched hatch that slides slowly across the frame
				if(!isJourney && tier >= 4) {
					const int step = Scale(10);
					const int off = static_cast<int>((nowMs / 70) % step);
					const irr::video::SColor hatch(tier >= 5 ? 16 : 12, tierCol.getRed(), tierCol.getGreen(), tierCol.getBlue());
					for(int y = cardRect.UpperLeftCorner.Y + 2 + off; y < cardRect.LowerRightCorner.Y - 2; y += step)
						driver->draw2DRectangle(hatch, irr::core::recti(cardRect.UpperLeftCorner.X + 2, y, cardRect.LowerRightCorner.X - 2, y + 1));
				}
			}

			// 2px Outer Card Border (rainbow/tier pulse for S/SS/SSS, or modifier glow in Journey)
			const irr::video::SColor frameOutCol = (isJourney && journeyModTier >= 0) ? journeyGlowCol : ((tier >= 4) ? tierCol : borderCol);
			const bool special = tier >= 4 || (isJourney && journeyModTier >= 0);
			if(!themed || special)
				driver->draw2DRectangleOutline(cardRect, frameOutCol);
			if(!themed || special)
				driver->draw2DRectangleOutline(irr::core::recti(cardRect.UpperLeftCorner.X + 1, cardRect.UpperLeftCorner.Y + 1, cardRect.LowerRightCorner.X - 1, cardRect.LowerRightCorner.Y - 1), frameOutCol);

			const int pad = Scale(8);
			const int innerL = cardRect.UpperLeftCorner.X + pad;
			const int innerR = cardRect.LowerRightCorner.X - pad;
			int curY = cardRect.UpperLeftCorner.Y + pad;

			// 1. Framed Card Name Header
			const int hdrH = Scale(32);
			const irr::core::recti hdrRect(innerL, curY, innerR, curY + hdrH);
			if(themed)
				DuelTheme::Draw(DuelTheme::TITLE, hdrRect, nullptr, kindTint);
			else {
				driver->draw2DRectangle(headerBg, hdrRect);
				driver->draw2DRectangleOutline(hdrRect, innerBorder);
			}

			const int attrSz = Scale(22);
			const irr::core::recti attrRect(hdrRect.LowerRightCorner.X - attrSz - Scale(5), curY + (hdrH - attrSz) / 2, hdrRect.LowerRightCorner.X - Scale(5), curY + (hdrH + attrSz) / 2);
			if(cd) {
				irr::video::ITexture* attrTex = nullptr;
				if(cd->type & TYPE_SPELL) attrTex = tIconSpell;
				else if(cd->type & TYPE_TRAP) attrTex = tIconTrap;
				else if(cd->attribute & ATTRIBUTE_EARTH) attrTex = tIconAttr[0];
				else if(cd->attribute & ATTRIBUTE_WATER) attrTex = tIconAttr[1];
				else if(cd->attribute & ATTRIBUTE_FIRE) attrTex = tIconAttr[2];
				else if(cd->attribute & ATTRIBUTE_WIND) attrTex = tIconAttr[3];
				else if(cd->attribute & ATTRIBUTE_LIGHT) attrTex = tIconAttr[4];
				else if(cd->attribute & ATTRIBUTE_DARK) attrTex = tIconAttr[5];
				else if(cd->attribute & ATTRIBUTE_DIVINE) attrTex = tIconAttr[6];
				if(attrTex) {
					const auto isz = attrTex->getOriginalSize();
					driver->draw2DImage(attrTex, attrRect, irr::core::recti(0, 0, isz.Width, isz.Height), 0, 0, true);
				}
			}
			if(guiFont && stName && wcscmp(stName->getText(), L"")) {
				const irr::core::recti nameRc(hdrRect.UpperLeftCorner.X + Scale(7), hdrRect.UpperLeftCorner.Y + Scale(2), attrRect.UpperLeftCorner.X - Scale(5), hdrRect.LowerRightCorner.Y - Scale(2));
				irr::video::SColor nameCol = titleCol;
				const bool nameFoil = !isJourney && tier >= 3;
				float nameK = 0.0f;
				if(nameFoil) {
					const irr::u32 nPeriod = tier >= 5 ? 2400u : (tier == 4 ? 2800u : 3300u);
					nameK = FoilTwinkle(nowMs, nPeriod, 0);
					nameCol = irr::video::SColor(255,
						titleCol.getRed() + static_cast<irr::u32>((255 - titleCol.getRed()) * nameK * 0.8f),
						titleCol.getGreen() + static_cast<irr::u32>((255 - titleCol.getGreen()) * nameK * 0.8f),
						titleCol.getBlue() + static_cast<irr::u32>((255 - titleCol.getBlue()) * nameK * 0.8f));
				}
				if(themed)
					DuelTheme::DrawFit({ titleFont, guiFont, adFont }, stName->getText(), nameRc, nameCol, 0, false);
				else
					guiFont->drawustring(stName->getText(), nameRc, nameCol, false, true, &nameRc);
				if(nameFoil) {
					// a glint that travels along the name together with the frame sweep
					const irr::u32 nPeriod = tier >= 5 ? 2400u : (tier == 4 ? 2800u : 3300u);
					const float ph = static_cast<float>(nowMs % nPeriod) / static_cast<float>(nPeriod);
					const int gx = nameRc.UpperLeftCorner.X + static_cast<int>(nameRc.getWidth() * ph);
					const int gy = (nameRc.UpperLeftCorner.Y + nameRc.LowerRightCorner.Y) / 2;
					const irr::video::SColor gcol = tier >= 5 ? FoilHue(ph * 12.5f, 255) : tierCol;
					DrawGlint(driver, gx, gy, Scale(9), std::sin(ph * 3.14159265f), gcol);
				}
			}
			curY += hdrH + Scale(5);

			// 2. Quick Info Strip (Kind Tag on left | Level Star + Tier Badge on right)
			const int stripH = Scale(24);
			const irr::core::recti stripRect(innerL, curY, innerR, curY + stripH);
			if(!themed)
				area(DuelTheme::INSET, stripRect, irr::video::SColor(0x78080706));

			int rightEdge = stripRect.LowerRightCorner.X - Scale(4);
			if(!isJourney) {
				const int bw = Scale(tier >= 5 ? 32 : (tier == 4 ? 26 : 20));
				const int bh = Scale(16);
				const irr::core::recti bRect(stripRect.LowerRightCorner.X - bw - Scale(4), curY + (stripH - bh) / 2, stripRect.LowerRightCorner.X - Scale(4), curY + (stripH + bh) / 2);
				driver->draw2DRectangle(irr::video::SColor(235, 18, 14, 10), bRect);
				driver->draw2DRectangleOutline(bRect, tierCol);
				if(adFont)
					adFont->drawustring(tierLbl, bRect, tierCol, true, true, &bRect);
				rightEdge = bRect.UpperLeftCorner.X - Scale(6);
			}
			const bool isMonster = cd && ((cd->type & TYPE_MONSTER) != 0);
			if(isMonster) {
				const std::wstring lvStr = epro::format(L"{}", cd->level);
				const int lvTextW = Scale(16);
				const int starSz = Scale(14);
				const irr::core::recti lvTxtRc(rightEdge - lvTextW, curY, rightEdge, curY + stripH);
				if(adFont)
					adFont->drawustring(lvStr.c_str(), lvTxtRc, DuelTheme::Get(DuelTheme::STAR), false, true, &lvTxtRc);
				const irr::core::recti starRc(lvTxtRc.UpperLeftCorner.X - starSz - Scale(2), curY + (stripH - starSz) / 2, lvTxtRc.UpperLeftCorner.X - Scale(2), curY + (stripH + starSz) / 2);
				if(tIconStar) {
					const auto ssz = tIconStar->getOriginalSize();
					driver->draw2DImage(tIconStar, starRc, irr::core::recti(0, 0, ssz.Width, ssz.Height), 0, 0, true);
				}
				rightEdge = starRc.UpperLeftCorner.X - Scale(6);
			}
			if(cd && textFont) {
				std::wstring kindStr;
				if(isMonster) {
					kindStr = gDataManager->FormatRace(cd->race);
					if(cd->type & TYPE_FUSION) kindStr += isVi ? L" • Dung Hợp" : L" • Fusion";
					else if(cd->type & TYPE_RITUAL) kindStr += isVi ? L" • Nghi Lễ" : L" • Ritual";
					else if(cd->type & TYPE_EFFECT) kindStr += isVi ? L" • Hiệu Ứng" : L" • Effect";
					else kindStr += isVi ? L" • Thường" : L" • Normal";
				} else {
					kindStr = gDataManager->FormatType(cd->type);
				}
				const irr::core::recti kindRc(stripRect.UpperLeftCorner.X + Scale(6), curY, rightEdge, curY + stripH);
				textFont->drawustring(kindStr.c_str(), kindRc, DuelTheme::Get(DuelTheme::BODY), false, true, &kindRc);
			}
			curY += stripH + Scale(6);

			// 3. Framed Artwork Box with Side ATK (Left) and Side DEF (Right) for Monsters
			const int artBoxH = Scale(126);
			const irr::core::recti artBoxRc(innerL, curY, innerR, curY + artBoxH);
			area(DuelTheme::INSET, artBoxRc, irr::video::SColor(0x960a0806));

			const int layout = themed ? DuelTheme::Layout().cardLayout : 0;
			const int artSize = Scale(112);
			const int artCY = (artBoxRc.UpperLeftCorner.Y + artBoxRc.LowerRightCorner.Y) / 2;
			const int artEdge = (artBoxH - artSize) / 2;
			const int artCX = layout == 2 ? artBoxRc.UpperLeftCorner.X + artEdge + artSize / 2 : (artBoxRc.UpperLeftCorner.X + artBoxRc.LowerRightCorner.X) / 2;
			irr::core::recti artRect(artCX - artSize / 2, artCY - artSize / 2, artCX + artSize / 2, artCY + artSize / 2);
			// the part of the square picture that is shown: all of it, or a wide band of its upper half
			float artTop = 0.0f, artShare = 1.0f;
			if(layout == 1) {
				artRect = irr::core::recti(artBoxRc.UpperLeftCorner.X + artEdge, artRect.UpperLeftCorner.Y, artBoxRc.LowerRightCorner.X - artEdge, artRect.LowerRightCorner.Y);
				artShare = std::min(1.0f, static_cast<float>(artRect.getHeight()) / std::max(1, artRect.getWidth()));
				artTop = (1.0f - artShare) * 0.3f;
			}

			auto* artTex = imageManager.GetTextureCard(showingcard, imgType::ART);
			if(artTex) {
				const auto tsz = artTex->getOriginalSize();
				const irr::core::recti srcCrop(static_cast<irr::s32>(tsz.Width * 0.125f), static_cast<irr::s32>(tsz.Height * (0.185f + 0.51f * artTop)),
											   static_cast<irr::s32>(tsz.Width * 0.875f), static_cast<irr::s32>(tsz.Height * (0.185f + 0.51f * (artTop + artShare))));
				driver->draw2DImage(artTex, artRect, srcCrop, 0, 0, true);
			}
			if(!isJourney && tier >= 3 && artTex) {
				auto it = s_foilDetail.find(static_cast<uint32_t>(showingcard));
				if(it == s_foilDetail.end())
					it = s_foilDetail.emplace(static_cast<uint32_t>(showingcard), ComputeFoilDetail(driver, artTex, static_cast<uint32_t>(showingcard))).first;
				const FoilDetail& fd = it->second;
				const int aw = artRect.getWidth();
				const int ah = artRect.getHeight();
				const float tms = static_cast<float>(nowMs);
				// the highlight map, lit by a diagonal sweep (and faintly all the time)
				if(fd.tex) {
					const irr::u32 sPeriod = tier >= 5 ? 2800u : (tier == 4 ? 3200u : 3600u);
					const float bw = 0.24f;
					const float centre = -bw + (1.0f + 2.0f * bw) * (static_cast<float>(nowMs % sPeriod) / static_cast<float>(sPeriod));
					const auto tsz = fd.tex->getOriginalSize();
					const float aMax = tier >= 5 ? 255.0f : (tier == 4 ? 245.0f : 235.0f);
					FoilCells(artRect, 8, Scale(8), centre, bw, 0.16f,
						[&](const irr::core::recti& cell, const float* uu, const float* a, float fx0, float fy0, float fx1, float fy1) {
							irr::video::SColor c[4];
							for(int k = 0; k < 4; k++) {
								irr::video::SColor base = tier >= 5 ? FoilHue(uu[k] * 5.0f + tms / 800.0f, 255) : (tier == 4 ? irr::video::SColor(255, 255, 200, 222) : irr::video::SColor(255, 255, 238, 170));
								c[k] = irr::video::SColor(static_cast<irr::u32>(aMax * a[k]), base.getRed(), base.getGreen(), base.getBlue());
							}
							const irr::core::recti src(static_cast<irr::s32>(fx0 * tsz.Width), static_cast<irr::s32>((artTop + fy0 * artShare) * tsz.Height),
								static_cast<irr::s32>(fx1 * tsz.Width), static_cast<irr::s32>((artTop + fy1 * artShare) * tsz.Height));
							driver->draw2DImage(fd.tex, cell, src, 0, c, true);
						});
				}
				// star glints sitting on the picture's own highlights
				const size_t nGl = tier >= 5 ? 6 : (tier == 4 ? 5 : 4);
				for(size_t i = 0; i < fd.glints.size() && i < nGl; i++) {
					const auto& g = fd.glints[i];
					const float gy = (g.y - artTop) / artShare;
					if(gy < 0.0f || gy > 1.0f)
						continue;
					const float tw = FoilTwinkle(nowMs, 2300u + static_cast<irr::u32>(i % 3) * 550u, static_cast<irr::u32>(i) * 640u);
					const int r = Scale(5) + static_cast<int>(Scale(9) * g.s);
					const irr::video::SColor gc = tier >= 5 ? FoilHue(static_cast<float>(i) * 1.3f + tms / 900.0f, 255) : (tier == 4 ? irr::video::SColor(255, 255, 190, 215) : irr::video::SColor(255, 255, 235, 150));
					DrawGlint(driver, artRect.UpperLeftCorner.X + static_cast<int>(g.x * aw), artRect.UpperLeftCorner.Y + static_cast<int>(gy * ah), r, tw, gc);
				}
			}
			const irr::video::SColor artOutCol = (isJourney && journeyModTier >= 0) ? journeyGlowCol : (isJourney ? innerBorder : tierCol);
			if(!themed || artOutCol != innerBorder)
				driver->draw2DRectangleOutline(artRect, artOutCol);
			if(!themed || artOutCol != innerBorder)
				driver->draw2DRectangleOutline(irr::core::recti(artRect.UpperLeftCorner.X + 1, artRect.UpperLeftCorner.Y + 1, artRect.LowerRightCorner.X - 1, artRect.LowerRightCorner.Y - 1), artOutCol);

			if(isMonster) {
				const int statPad = Scale(5);
				const int statH = Scale(54);
				const int statTop = artCY - statH / 2;
				irr::core::recti atkBox(artBoxRc.UpperLeftCorner.X + statPad, statTop, artRect.UpperLeftCorner.X - statPad, statTop + statH);
				irr::core::recti defBox(artRect.LowerRightCorner.X + statPad, statTop, artBoxRc.LowerRightCorner.X - statPad, statTop + statH);
				if(layout == 1) { // two plates over the lower corners of the picture
					const int w = Scale(96), h = Scale(30);
					atkBox = irr::core::recti(artRect.UpperLeftCorner.X, artRect.LowerRightCorner.Y - h, artRect.UpperLeftCorner.X + w, artRect.LowerRightCorner.Y);
					defBox = irr::core::recti(artRect.LowerRightCorner.X - w, artRect.LowerRightCorner.Y - h, artRect.LowerRightCorner.X, artRect.LowerRightCorner.Y);
				} else if(layout == 2) { // stacked right of the picture
					const int x = artRect.LowerRightCorner.X + artEdge + Scale(2), right = artBoxRc.LowerRightCorner.X - artEdge;
					atkBox = irr::core::recti(x, artRect.UpperLeftCorner.Y, right, artCY - Scale(3));
					defBox = irr::core::recti(x, artCY + Scale(3), right, artRect.LowerRightCorner.Y);
				}
				auto stat = [&](const irr::core::recti& rc, const wchar_t* label, int value, irr::video::SColor color) {
					DuelTheme::Draw(DuelTheme::STAT, rc);
					const auto text = value < 0 ? std::wstring(L"?") : epro::to_wstring(value);
					const int split = rc.UpperLeftCorner.X + rc.getWidth() * 42 / 100;
					if(layout == 0) {
						DuelTheme::DrawFit({ adFont }, label, { rc.UpperLeftCorner.X, rc.UpperLeftCorner.Y + Scale(5), rc.LowerRightCorner.X, rc.UpperLeftCorner.Y + Scale(21) }, DuelTheme::Get(DuelTheme::MUTED));
						DuelTheme::DrawFit({ titleFont, numFont }, text, { rc.UpperLeftCorner.X, rc.UpperLeftCorner.Y + Scale(20), rc.LowerRightCorner.X, rc.LowerRightCorner.Y - Scale(3) }, color);
					} else {
						DuelTheme::DrawFit({ adFont }, label, { rc.UpperLeftCorner.X + Scale(4), rc.UpperLeftCorner.Y, split, rc.LowerRightCorner.Y }, DuelTheme::Get(DuelTheme::MUTED));
						DuelTheme::DrawFit({ layout == 2 ? lpFont : titleFont, titleFont, numFont }, text, { split, rc.UpperLeftCorner.Y, rc.LowerRightCorner.X - Scale(4), rc.LowerRightCorner.Y }, color);
					}
				};
				if(themed) {
					stat(atkBox, L"ATK", cd->attack, DuelTheme::Get(DuelTheme::ATK));
					stat(defBox, L"DEF", cd->defense, DuelTheme::Get(DuelTheme::DEF));
				} else {
				// Left: ATK Box
				driver->draw2DRectangle(irr::video::SColor(0x28ffd25f), atkBox);
				driver->draw2DRectangleOutline(atkBox, irr::video::SColor(0x66ffd76e));
				if(adFont) {
					const irr::core::recti aLbl(atkBox.UpperLeftCorner.X, atkBox.UpperLeftCorner.Y + Scale(6), atkBox.LowerRightCorner.X, atkBox.UpperLeftCorner.Y + Scale(22));
					adFont->drawustring(L"ATK", aLbl, irr::video::SColor(0xffe6c57a), true, true, &aLbl);
				}
				if(guiFont) {
					const std::wstring atkStr = (cd->attack < 0) ? L"?" : epro::format(L"{}", cd->attack);
					const irr::core::recti aVal(atkBox.UpperLeftCorner.X, atkBox.UpperLeftCorner.Y + Scale(22), atkBox.LowerRightCorner.X, atkBox.LowerRightCorner.Y - Scale(4));
					guiFont->drawustring(atkStr.c_str(), aVal, irr::video::SColor(0xffffe47a), true, true, &aVal);
				}

				// Right: DEF Box
				driver->draw2DRectangle(irr::video::SColor(0x2873c3ff), defBox);
				driver->draw2DRectangleOutline(defBox, irr::video::SColor(0x6687cdff));
				if(adFont) {
					const irr::core::recti dLbl(defBox.UpperLeftCorner.X, defBox.UpperLeftCorner.Y + Scale(6), defBox.LowerRightCorner.X, defBox.UpperLeftCorner.Y + Scale(22));
					adFont->drawustring(L"DEF", dLbl, irr::video::SColor(0xff9ed2f7), true, true, &dLbl);
				}
				if(guiFont) {
					const std::wstring defStr = (cd->defense < 0) ? L"?" : epro::format(L"{}", cd->defense);
					const irr::core::recti dVal(defBox.UpperLeftCorner.X, defBox.UpperLeftCorner.Y + Scale(22), defBox.LowerRightCorner.X, defBox.LowerRightCorner.Y - Scale(4));
					guiFont->drawustring(defStr.c_str(), dVal, irr::video::SColor(0xffbde4ff), true, true, &dVal);
				}
				}
			}
			curY += artBoxH + Scale(6);

			// Journey modifiers: word-wrapped rows, each in its rarity colour
			const int effBottom = cardRect.LowerRightCorner.Y - pad;
			std::vector<std::pair<uint8_t, std::wstring>> modRows;
			int rowH = 0;
			int modH = 0;
			if(textFont && !cardInfoMods.empty()) {
				const auto maxW = static_cast<irr::u32>(std::max(0, innerR - innerL - Scale(12)));
				for(const auto& mod : cardInfoMods) {
					std::wstring row;
					size_t pos = 0;
					while(pos < mod.second.size()) {
						size_t end = mod.second.find(L' ', pos);
						if(end == std::wstring::npos)
							end = mod.second.size();
						const std::wstring word = mod.second.substr(pos, end - pos);
						pos = end + 1;
						const std::wstring longer = row.empty() ? word : row + L' ' + word;
						if(!row.empty() && textFont->getDimension(longer.c_str()).Width > maxW) {
							modRows.emplace_back(mod.first, row);
							row = word;
						} else
							row = longer;
					}
					if(!row.empty())
						modRows.emplace_back(mod.first, row);
				}
				rowH = static_cast<int>(textFont->getDimension(L"Ay").Height) + Scale(1);
				// just tall enough for the rows, but always leave some room for the effect text
				const int room = std::max(0, effBottom - curY - Scale(80));
				modH = std::min(static_cast<int>(modRows.size()) * rowH + Scale(8), room);
			}

			// 4. Effect Description Box (Maximum vertical room)
			const irr::core::recti effBox(innerL, curY, innerR, modH > 0 ? effBottom - modH - Scale(5) : effBottom);
			area(DuelTheme::INSET, effBox, effectBg);
			if(stText->getParent()) {
				auto textRect = stText->getRelativePosition();
				const int textBottom = effBox.LowerRightCorner.Y - Scale(2) - stText->getParent()->getAbsolutePosition().UpperLeftCorner.Y;
				if(textRect.LowerRightCorner.Y != textBottom) {
					textRect.LowerRightCorner.Y = textBottom;
					stText->setRelativePosition(textRect);
				}
			}
			stText->draw();

			// 5. Modifier box at the bottom
			if(modH > 0) {
				const irr::core::recti modBox(innerL, effBottom - modH, innerR, effBottom);
				area(DuelTheme::INSET, modBox, effectBg);
				int rowY = modBox.UpperLeftCorner.Y + Scale(4);
				for(const auto& row : modRows) {
					const auto col = row.first == 0 && !themed ? irr::video::SColor(255, 190, 184, 172) : TierColor(row.first);
					const irr::core::recti rowRc(modBox.UpperLeftCorner.X + Scale(6), rowY, modBox.LowerRightCorner.X - Scale(6), rowY + rowH);
					textFont->drawustring(row.second.c_str(), rowRc, col, false, true, &modBox);
					rowY += rowH;
				}
			}
		}
	}
	if(CampaignMode::IsActive() && dInfo.isInDuel && btnPause && btnPause->isVisible()) {
		auto pr = btnPause->getAbsolutePosition();
		if(themed)
			pr = DuelTheme::DrawButton(DuelTheme::PAUSE, pr, btnPause, btnPause->isPressed());
		else {
		driver->draw2DRectangle(pr, irr::video::SColor(0xee2e2214), irr::video::SColor(0xee2e2214), irr::video::SColor(0xf4130e09), irr::video::SColor(0xf4130e09));
		driver->draw2DRectangleOutline(pr, irr::video::SColor(0xffe0b858));
		driver->draw2DRectangleOutline(irr::core::recti(pr.UpperLeftCorner.X + 1, pr.UpperLeftCorner.Y + 1, pr.LowerRightCorner.X - 1, pr.LowerRightCorner.Y - 1), irr::video::SColor(0x66ffe89a));
		}
		const auto pauseColor = DuelTheme::Get(DuelTheme::PAUSE_TEXT);
		const int cx = (pr.UpperLeftCorner.X + pr.LowerRightCorner.X) / 2;
		const int cy = (pr.UpperLeftCorner.Y + pr.LowerRightCorner.Y) / 2;
		const int bw = std::max(2, Scale(4));
		const int bh = std::max(6, Scale(9));
		const int gap = std::max(2, Scale(3));
		driver->draw2DRectangle(pauseColor, irr::core::recti(cx - gap - bw, cy - bh, cx - gap, cy + bh));
		driver->draw2DRectangle(pauseColor, irr::core::recti(cx + gap, cy - bh, cx + gap + bw, cy + bh));
	}
	const bool inCustomDuel = (CampaignMode::IsActive() || CampaignMode::IsReplayOnly()) && dInfo.isInDuel;
	if(inCustomDuel && wPhase && wPhase->isVisible() && themed)
		DrawThemedPhases();
	else if(inCustomDuel && wPhase && wPhase->isVisible()) {
		const bool isMyTurn = (dInfo.turn <= 0) ? dInfo.isFirst : (dInfo.isFirst == ((dInfo.turn % 2) == 1));
		irr::gui::IGUIButton* slot0Btn = (btnShuffle && btnShuffle->isVisible()) ? btnShuffle : btnDP;
		irr::gui::IGUIButton* slotBtns[6] = { slot0Btn, btnSP, btnM1, btnBP, btnM2, btnEP };
		const wchar_t* slotFallback[6] = { L"DP", L"SP", L"M1", L"BP", L"M2", L"EP" };
		for(int si = 0; si < 6; ++si) {
			auto* pb = slotBtns[si];
			if(!pb)
				continue;
			const auto brc = Pressed(pb->getAbsolutePosition(), pb, Scale(2));
			const bool isShuffle = (pb == btnShuffle && pb->isVisible());
			const bool isVis = pb->isVisible();
			const bool isActivePhase = isVis && !isShuffle && !pb->isEnabled();
			const bool isClickable = isVis && (isShuffle || pb->isEnabled());

			irr::video::SColor fillTop, fillBot, outerBorder, innerBorder, textCol;
			if(isMyTurn || isShuffle) {
				// Pharaoh Gold & Obsidian Stone theme (matches Lobby & Mat!)
				if(isActivePhase) {
					fillTop = 0xfae8bc4e;
					fillBot = 0xfa9c6e18;
					outerBorder = 0xfffff2a8;
					innerBorder = 0xffd4a030;
					textCol = 0xff160f04;
				} else if(isClickable) {
					fillTop = 0xf0302418;
					fillBot = 0xf216110b;
					outerBorder = 0xffd6ad54;
					innerBorder = 0x77ffe28a;
					textCol = 0xfff5e8cc;
				} else {
					fillTop = 0x7016110c;
					fillBot = 0x700c0907;
					outerBorder = 0x667a5c28;
					innerBorder = 0x403c2c14;
					textCol = 0x7ac4b496;
				}
			} else {
				// Crimson Ruby theme (Opponent turn)
				if(isActivePhase) {
					fillTop = 0xfac42b3c;
					fillBot = 0xfa6e121c;
					outerBorder = 0xffff96a0;
					innerBorder = 0xffd94452;
					textCol = 0xffffffff;
				} else if(isClickable) {
					fillTop = 0xeb4a141c;
					fillBot = 0xeb24090d;
					outerBorder = 0xffde5c64;
					innerBorder = 0xff7a2228;
					textCol = 0xffffe0e0;
				} else {
					fillTop = 0x62260c10;
					fillBot = 0x62140608;
					outerBorder = 0x5ca84248;
					innerBorder = 0x425c1c20;
					textCol = 0x6ae8c0c0;
				}
			}

			driver->draw2DRectangle(brc, fillTop, fillTop, fillBot, fillBot);
			if(isActivePhase) {
				driver->draw2DRectangle(irr::video::SColor(0x38ffffff), irr::core::recti(brc.UpperLeftCorner.X + 2, brc.UpperLeftCorner.Y + 2, brc.LowerRightCorner.X - 2, brc.UpperLeftCorner.Y + std::max(3, brc.getHeight() / 3)));
			}
			driver->draw2DRectangleOutline(brc, outerBorder);
			driver->draw2DRectangleOutline(irr::core::recti(brc.UpperLeftCorner.X + 1, brc.UpperLeftCorner.Y + 1, brc.LowerRightCorner.X - 1, brc.LowerRightCorner.Y - 1), innerBorder);
			const wchar_t* lbl = (pb->getText() && wcscmp(pb->getText(), L"")) ? pb->getText() : slotFallback[si];
			if(guiFont && lbl && wcscmp(lbl, L"")) // a long word ("Shuffle") gets the smaller font
				DuelTheme::DrawFit({ guiFont, adFont }, lbl, brc, textCol);
		}
	}
	if(CampaignMode::IsReplayOnly() && dInfo.isInDuel && wReplayControl && wReplayControl->isVisible())
		DrawReplayBar();
	irr::gui::IGUIElement* modalWins[] = {
		wHand, wFTSelect, wQuery, wOptions, wPosSelect,
		wCardSelect, wCardDisplay, wANNumber, wANCard,
		wANAttribute, wANRace, wMessage, wPauseMenu, gSettings.window
	};
	bool anyModalVisible = false;
	if(inCustomDuel) {
		for(auto* mw : modalWins) {
			if(mw && mw->isVisible()) {
				anyModalVisible = true;
				break;
			}
		}
	}
	const bool cmdVisible = CampaignMode::IsActive() && dInfo.isInDuel && wCmdMenu && wCmdMenu->isVisible() && showingcard != 0;
	if(CampaignMode::IsActive() && !dInfo.isInDuel && guiFont) {
		const bool isVi = CampaignMode::GetLanguage() == "vi";
		const auto scrSz = driver->getScreenSize();
		const int w = static_cast<int>(scrSz.Width);
		const int h = static_cast<int>(scrSz.Height);
		const int boxW = std::min(w - Scale(40), Scale(420));
		const int boxH = Scale(78);
		const int bx = (w - boxW) / 2;
		const int by = h - boxH - Scale(34);
		const irr::core::recti loadBox(bx, by, bx + boxW, by + boxH);
		if(themed)
			DuelTheme::Draw(DuelTheme::PANEL, loadBox);
		else {
			driver->draw2DRectangle(loadBox, irr::video::SColor(0xe61c150e), irr::video::SColor(0xe61c150e), irr::video::SColor(0xf20e0a07), irr::video::SColor(0xf20e0a07));
			driver->draw2DRectangleOutline(loadBox, irr::video::SColor(0xffe0b858));
			driver->draw2DRectangleOutline(irr::core::recti(bx + 1, by + 1, bx + boxW - 1, by + boxH - 1), irr::video::SColor(0x66ffe89a));
		}
		const irr::core::recti titleRc(bx + Scale(12), by + Scale(10), bx + boxW - Scale(12), by + Scale(38));
		titleFont->drawustring(isVi ? L"ĐANG TRIỆU HỒI ĐẤU TRƯỜNG..." : L"SUMMONING DUEL ARENA...", titleRc, themed ? DuelTheme::Get(DuelTheme::BODY) : irr::video::SColor(0xffffe47a), true, true, &titleRc);

		// Animated sliding gold progress bar
		const int barPad = Scale(24);
		const int barH = Scale(10);
		const int barY = by + Scale(48);
		const irr::core::recti trackRc(bx + barPad, barY, bx + boxW - barPad, barY + barH);
		if(themed)
			DuelTheme::Draw(DuelTheme::TRACK, trackRc);
		else {
			driver->draw2DRectangle(irr::video::SColor(0xff0b0806), trackRc);
			driver->draw2DRectangleOutline(trackRc, irr::video::SColor(0xff9c7830));
		}
		const int trackW = trackRc.getWidth() - 4;
		const int segW = std::max(Scale(44), trackW / 3);
		const float t = static_cast<float>(device->getTimer()->getTime() % 1400) / 1400.0f;
		const int segX = trackRc.UpperLeftCorner.X + 2 + static_cast<int>((trackW + segW) * t) - segW;
		const irr::core::recti fillRc(
			std::max(trackRc.UpperLeftCorner.X + 2, segX),
			trackRc.UpperLeftCorner.Y + 2,
			std::min(trackRc.LowerRightCorner.X - 2, segX + segW),
			trackRc.LowerRightCorner.Y - 2
		);
		if(themed)
			driver->draw2DRectangle(DuelTheme::Get(DuelTheme::LINE), fillRc);
		else if(fillRc.LowerRightCorner.X > fillRc.UpperLeftCorner.X) {
			driver->draw2DRectangle(fillRc, irr::video::SColor(0xffffe680), irr::video::SColor(0xfff0b838), irr::video::SColor(0xffb87e1c), irr::video::SColor(0xff9c6812));
		}
	}
	if(inCustomDuel && (anyModalVisible || cmdVisible)) {
		driver->draw2DRectangle(DuelTheme::Get(DuelTheme::SCRIM), Resize(302, 0, 1024, 640));
	}
	auto* actionFont = titleFont;
	auto drawStyledActionBtn = [&](irr::gui::IGUIButton* b, int styleKind) {
		// styleKind: 0 = stone, 1 = primary gold, 2 = danger red
		if(!b || !b->isVisible())
			return;
		if(themed) {
			if(b->getParent() && b->getAbsolutePosition().LowerRightCorner.Y > b->getParent()->getAbsolutePosition().LowerRightCorner.Y + Scale(2))
				return; // the box is still opening
			const auto frame = !b->isEnabled() ? DuelTheme::BTN_OFF : styleKind == 1 ? DuelTheme::BTN_PRIMARY : styleKind == 2 ? DuelTheme::BTN_DANGER : DuelTheme::BTN;
			const auto color = styleKind == 1 ? DuelTheme::PRIMARY_TEXT : styleKind == 2 ? DuelTheme::DANGER_TEXT : DuelTheme::BTN_TEXT;
			const auto r = DuelTheme::DrawButton(frame, b->getAbsolutePosition(), b, b->isPressed());
			DuelTheme::DrawFit({ actionFont, textFont, adFont }, b->getText(), { r.UpperLeftCorner.X + Scale(4), r.UpperLeftCorner.Y, r.LowerRightCorner.X - Scale(4), r.LowerRightCorner.Y }, DuelTheme::Get(color));
			return;
		}
		const auto brc = Pressed(b->getAbsolutePosition(), b, Scale(2));
		irr::video::SColor topC(0xf234281b), botC(0xf518120c), outB(0xffc99e44), inB(0x66ffe28a), txtC(0xfff5e8cc);
		if(styleKind == 1) {
			topC = 0xfae6b94c; botC = 0xfa966916; outB = 0xfffff0a6; inB = 0x99ffffff; txtC = 0xff160f04;
		} else if(styleKind == 2) {
			topC = 0xf27a202c; botC = 0xf53d0d14; outB = 0xffe86474; inB = 0x66ffb0b8; txtC = 0xffffe6e8;
		}
		driver->draw2DRectangle(brc, topC, topC, botC, botC);
		driver->draw2DRectangleOutline(brc, outB);
		driver->draw2DRectangleOutline(irr::core::recti(brc.UpperLeftCorner.X + 1, brc.UpperLeftCorner.Y + 1, brc.LowerRightCorner.X - 1, brc.LowerRightCorner.Y - 1), inB);
		if(guiFont && b->getText() && wcscmp(b->getText(), L"")) {
			guiFont->drawustring(b->getText(), brc, txtC, true, true, &brc);
		}
	};
	if(inCustomDuel && anyModalVisible) {
		for(auto* mw : modalWins) {
			if(!mw || !mw->isVisible())
				continue;
			const auto mrc = mw->getAbsolutePosition();
			const int hdrH = std::min(mrc.getHeight(), Scale(mw == wHand || mw == wPauseMenu ? 34 : themed && mw == gSettings.window ? 19 : 26));
			const irr::core::recti hdrRect(mrc.UpperLeftCorner.X, mrc.UpperLeftCorner.Y, mrc.LowerRightCorner.X, mrc.UpperLeftCorner.Y + hdrH);
			if(themed) {
				DuelTheme::Draw(DuelTheme::PANEL, mrc);
				DuelTheme::Draw(DuelTheme::HEADER, hdrRect);
			} else {
			driver->draw2DRectangle(mrc, irr::video::SColor(0xf41e1710), irr::video::SColor(0xf41e1710), irr::video::SColor(0xf80e0b08), irr::video::SColor(0xf80e0b08));
			driver->draw2DRectangle(hdrRect, irr::video::SColor(0xf5422e14), irr::video::SColor(0xf5422e14), irr::video::SColor(0xf5261a0c), irr::video::SColor(0xf5261a0c));
			driver->draw2DRectangle(irr::video::SColor(0xffd6ad54), irr::core::recti(mrc.UpperLeftCorner.X, mrc.UpperLeftCorner.Y + hdrH - 1, mrc.LowerRightCorner.X, mrc.UpperLeftCorner.Y + hdrH));
			driver->draw2DRectangleOutline(mrc, irr::video::SColor(0xffe6bd64));
			driver->draw2DRectangleOutline(irr::core::recti(mrc.UpperLeftCorner.X + 1, mrc.UpperLeftCorner.Y + 1, mrc.LowerRightCorner.X - 1, mrc.LowerRightCorner.Y - 1), irr::video::SColor(0xff7a5c24));
			}
			if(mw == wPauseMenu) {
				if(guiFont) {
					const bool isVi = CampaignMode::GetLanguage() == "vi";
					titleFont->drawustring(isVi ? L"TẠM DỪNG TRẬN ĐẤU" : L"DUEL PAUSED", hdrRect, DuelTheme::Get(DuelTheme::HEADER_TEXT), true, true, &hdrRect);
				}
				drawStyledActionBtn(btnPauseResume, 1);
				drawStyledActionBtn(btnPauseSettings, 0);
				drawStyledActionBtn(btnPauseSurrender, 2);
				continue;
			}
			if(!themed)
				mw->draw();
			else if(mw != wHand) {
				// frame, title and buttons in the interface's style; the other widgets draw themselves
				DuelTheme::Draw(DuelTheme::PANEL, mrc);
				for(auto* child : mw->getChildren()) {
					if(child->isVisible())
						child->draw();
				}
				const std::function<void(irr::gui::IGUIElement*)> restyle = [&](irr::gui::IGUIElement* parent) {
					for(auto* child : parent->getChildren()) {
						if(!child->isVisible())
							continue;
						if(child->getType() == irr::gui::EGUIET_BUTTON && child->getText() && *child->getText()) {
							// a button cut by a scrolled panel keeps the widget's own, clipped picture
							const auto full = child->getAbsolutePosition(), seen = child->getAbsoluteClippingRect();
							if(full.getHeight() == seen.getHeight())
								drawStyledActionBtn(static_cast<irr::gui::IGUIButton*>(child), child == btnFirst ? 1 : 0);
						} else
							restyle(child);
					}
				};
				restyle(mw);
				DuelTheme::Draw(DuelTheme::HEADER, hdrRect);
				const wchar_t* caption = mw->getText();
				if(mw == wFTSelect)
					caption = CampaignMode::GetLanguage() == "vi" ? L"BẠN ĐI TRƯỚC HAY ĐI SAU?" : L"GO FIRST OR SECOND?";
				if(caption)
					DuelTheme::DrawFit({ guiFont, adFont }, caption, { hdrRect.UpperLeftCorner.X + Scale(8), hdrRect.UpperLeftCorner.Y, hdrRect.LowerRightCorner.X - Scale(8), hdrRect.LowerRightCorner.Y }, DuelTheme::Get(DuelTheme::HEADER_TEXT));
			}
			if(themed && mw == wCardSelect) {
				// the cards already picked: a thick frame and a ribbon, not only another shade of the label
				const auto first = static_cast<size_t>(scrCardList->getPos() / 10);
				for(size_t i = 0; i < 5 && first + i < dField.selectable_cards.size(); ++i) {
					if(!btnCardSelect[i]->isVisible() || !dField.selectable_cards[first + i]->is_selected)
						continue;
					const auto rc = btnCardSelect[i]->getAbsolutePosition();
					for(int t = 0; t < Scale(4); ++t)
						driver->draw2DRectangleOutline(irr::core::recti(rc.UpperLeftCorner.X - t, rc.UpperLeftCorner.Y - t, rc.LowerRightCorner.X + t, rc.LowerRightCorner.Y + t), DuelTheme::Get(DuelTheme::SELECTED));
					const irr::core::recti ribbon(rc.UpperLeftCorner.X, rc.LowerRightCorner.Y - Scale(24), rc.LowerRightCorner.X, rc.LowerRightCorner.Y);
					driver->draw2DRectangle(DuelTheme::Get(DuelTheme::SELECTED), ribbon);
					DuelTheme::DrawFit({ textFont, adFont }, CampaignMode::GetLanguage() == "vi" ? L"ĐÃ CHỌN" : L"PICKED", ribbon, irr::video::SColor(0xffffffff));
				}
			}
			// Goat Pro: mark the mandatory cards of a chain selection inside the card list.
			if(mw == wCardSelect && dInfo.curMsg == MSG_SELECT_CHAIN) {
				// the window clips accents above capital height off its title: draw it again, centred
				if(!themed)
					driver->draw2DRectangle(hdrRect, irr::video::SColor(0xff3a2812), irr::video::SColor(0xff3a2812), irr::video::SColor(0xff261a0c), irr::video::SColor(0xff261a0c));
				if(guiFont && !themed)
					guiFont->drawustring(wCardSelect->getText(), hdrRect, irr::video::SColor(0xffffe68a), true, true);
				const auto first = static_cast<size_t>(scrCardList->getPos() / 10);
				const float pulse = 0.5f + 0.5f * std::sin(static_cast<float>(device->getTimer()->getTime() % 700) / 700.0f * 6.28318f);
				const irr::video::SColor glow(static_cast<irr::u32>(90 + 165 * pulse), 255, 70, 40);
				for(size_t i = 0; i < 5 && first + i < dField.selectable_cards.size(); ++i) {
					if(!btnCardSelect[i]->isVisible() || dField.selectable_cards[first + i]->chain_pick != CHAIN_PICK_MANDATORY)
						continue;
					const auto rc = btnCardSelect[i]->getAbsolutePosition();
					for(int t = 0; t < Scale(4); ++t)
						driver->draw2DRectangleOutline(irr::core::recti(rc.UpperLeftCorner.X - t, rc.UpperLeftCorner.Y - t, rc.LowerRightCorner.X + t, rc.LowerRightCorner.Y + t), glow);
					const irr::core::recti ribbon(rc.UpperLeftCorner.X, rc.LowerRightCorner.Y - Scale(24), rc.LowerRightCorner.X, rc.LowerRightCorner.Y);
					driver->draw2DRectangle(irr::video::SColor(0xe6a81e14), ribbon);
					if(guiFont)
						guiFont->drawustring(CampaignMode::GetLanguage() == "en" ? L"MANDATORY" : L"BẮT BUỘC", ribbon, irr::video::SColor(0xffffffff), true, true, &ribbon);
				}
			}
			if(mw == wQuery) {
				drawStyledActionBtn(btnYes, 1);
				drawStyledActionBtn(btnNo, 0);
			}
			if(mw == wHand && guiFont) {
				const bool isVi = CampaignMode::GetLanguage() == "vi";
				if(themed) {
					DuelTheme::Draw(DuelTheme::PANEL, mrc);
					DuelTheme::Draw(DuelTheme::HEADER, hdrRect);
				}
				const irr::core::recti handHdr(mrc.UpperLeftCorner.X + Scale(8), mrc.UpperLeftCorner.Y + Scale(2), mrc.LowerRightCorner.X - Scale(8), mrc.UpperLeftCorner.Y + hdrH - Scale(2));
				guiFont->drawustring(isVi ? L"OẲN TÙ TÌ — CHỌN NƯỚC ĐI" : L"ROCK PAPER SCISSORS", handHdr, themed ? DuelTheme::Get(DuelTheme::HEADER_TEXT) : irr::video::SColor(0xffffe07a), true, true, &handHdr);
				const wchar_t* rpsLabels[3] = {
					isVi ? L"Kéo" : L"Scissors",
					isVi ? L"Búa" : L"Rock",
					isVi ? L"Bao" : L"Paper"
				};
				const irr::video::SColor rpsOuter[3] = {
					irr::video::SColor(0xff6ec4ff),
					irr::video::SColor(0xffffb84d),
					irr::video::SColor(0xff5ce69e)
				};
				const irr::video::SColor rpsInner[3] = {
					irr::video::SColor(0xffffdf78),
					irr::video::SColor(0xffffe894),
					irr::video::SColor(0xffffdf78)
				};
				for(int hi = 0; hi < 3; ++hi) {
					if(!btnHand[hi])
						continue;
					const auto brc = Pressed(btnHand[hi]->getAbsolutePosition(), btnHand[hi], Scale(4));
					if(themed) {
						const auto& pic = imageManager.tHand[hi];
						const irr::core::recti card(brc.UpperLeftCorner.X, brc.UpperLeftCorner.Y, brc.LowerRightCorner.X, brc.LowerRightCorner.Y);
						if(pic)
							driver->draw2DImage(pic, card, { 0, 0, static_cast<irr::s32>(pic->getOriginalSize().Width), static_cast<irr::s32>(pic->getOriginalSize().Height) }, nullptr, nullptr, true);
						DuelTheme::DrawFit({ titleFont, guiFont }, rpsLabels[hi], { brc.UpperLeftCorner.X - Scale(6), brc.LowerRightCorner.Y + Scale(4), brc.LowerRightCorner.X + Scale(6), mrc.LowerRightCorner.Y - Scale(4) }, DuelTheme::Get(DuelTheme::BODY));
						continue;
					}
					driver->draw2DRectangleOutline(irr::core::recti(brc.UpperLeftCorner.X - 2, brc.UpperLeftCorner.Y - 2, brc.LowerRightCorner.X + 2, brc.LowerRightCorner.Y + 2), rpsOuter[hi]);
					driver->draw2DRectangleOutline(irr::core::recti(brc.UpperLeftCorner.X - 1, brc.UpperLeftCorner.Y - 1, brc.LowerRightCorner.X + 1, brc.LowerRightCorner.Y + 1), rpsInner[hi]);
					driver->draw2DRectangleOutline(brc, rpsOuter[hi]);
					const irr::core::recti lblRect(brc.UpperLeftCorner.X - Scale(6), brc.LowerRightCorner.Y + Scale(4), brc.LowerRightCorner.X + Scale(6), mrc.LowerRightCorner.Y - Scale(4));
					guiFont->drawustring(rpsLabels[hi], lblRect, irr::video::SColor(0xfff0e4c8), true, true, &mrc);
				}
			}
		}
	}
	if(cmdVisible) {
		const auto popRect = wCmdMenu->getAbsolutePosition();
		auto cd = gDataManager->GetCardData(showingcard);
		irr::video::SColor hdrTint(0xf5483312);
		irr::video::SColor cardBorderCol(0xffd6ad54);
		if(cd) {
			if(cd->type & TYPE_SPELL) { hdrTint = 0xf50f4636; cardBorderCol = 0xff4ae0b4; }
			else if(cd->type & TYPE_TRAP) { hdrTint = 0xf54e1435; cardBorderCol = 0xffea6bb2; }
			else if(cd->type & TYPE_FUSION) { hdrTint = 0xf53a1c56; cardBorderCol = 0xffb87aff; }
			else if(cd->type & TYPE_RITUAL) { hdrTint = 0xf516355c; cardBorderCol = 0xff6cb4ff; }
			else if(cd->type & TYPE_EFFECT) { hdrTint = 0xf5542710; cardBorderCol = 0xfff0924a; }
		}
		const bool column = themed && DuelTheme::Layout().menuColumn; // laid out by ClientField::ShowMenu
		const int hdrH = column ? Scale(40) : std::max(Scale(32), popRect.getHeight() - Scale(68));
		const irr::core::recti hdrRect(popRect.UpperLeftCorner.X, popRect.UpperLeftCorner.Y, popRect.LowerRightCorner.X, popRect.UpperLeftCorner.Y + hdrH);
		if(themed) {
			const auto tint = DuelTheme::Get(!cd ? DuelTheme::TINT_NORMAL : (cd->type & TYPE_SPELL) ? DuelTheme::TINT_SPELL : (cd->type & TYPE_TRAP) ? DuelTheme::TINT_TRAP : (cd->type & TYPE_FUSION) ? DuelTheme::TINT_FUSION
				: (cd->type & TYPE_RITUAL) ? DuelTheme::TINT_RITUAL : (cd->type & TYPE_EFFECT) ? DuelTheme::TINT_EFFECT : DuelTheme::TINT_NORMAL);
			DuelTheme::Draw(DuelTheme::PANEL, popRect);
			DuelTheme::Draw(DuelTheme::TITLE, hdrRect, nullptr, tint);
		} else {
		driver->draw2DRectangle(popRect, irr::video::SColor(0xf41e1710), irr::video::SColor(0xf41e1710), irr::video::SColor(0xf80e0b08), irr::video::SColor(0xf80e0b08));
		driver->draw2DRectangle(hdrTint, hdrRect);
		driver->draw2DRectangle(irr::video::SColor(0xffd6ad54), irr::core::recti(popRect.UpperLeftCorner.X, hdrRect.LowerRightCorner.Y - 1, popRect.LowerRightCorner.X, hdrRect.LowerRightCorner.Y));
		driver->draw2DRectangleOutline(popRect, cardBorderCol);
		driver->draw2DRectangleOutline(irr::core::recti(popRect.UpperLeftCorner.X + 1, popRect.UpperLeftCorner.Y + 1, popRect.LowerRightCorner.X - 1, popRect.LowerRightCorner.Y - 1), irr::video::SColor(0xffd6ad54));
		}

		// Goat Pro: the menu of a card that has to be activated says so under its name.
		const bool must = dInfo.curMsg == MSG_SELECT_CHAIN && dField.clicked_card
			&& dField.clicked_card->chain_pick == CHAIN_PICK_MANDATORY;
		const int nameBottom = must ? hdrRect.LowerRightCorner.Y - Scale(20) : hdrRect.LowerRightCorner.Y - Scale(2);
		if(guiFont && stName && wcscmp(stName->getText(), L"")) {
			const irr::core::recti nameRc(popRect.UpperLeftCorner.X + Scale(12), popRect.UpperLeftCorner.Y + Scale(must || themed ? 0 : 4), popRect.LowerRightCorner.X - Scale(12), nameBottom);
			if(themed)
				DuelTheme::DrawFit({ titleFont, guiFont, adFont }, stName->getText(), nameRc, DuelTheme::Get(DuelTheme::TITLE_TEXT));
			else
				guiFont->drawustring(stName->getText(), nameRc, irr::video::SColor(0xffffe68a), true, true, &hdrRect);
		}
		if(must && guiFont) {
			const irr::core::recti ribbon(popRect.UpperLeftCorner.X + 2, nameBottom, popRect.LowerRightCorner.X - 2, hdrRect.LowerRightCorner.Y - 1);
			driver->draw2DRectangle(irr::video::SColor(0xf5a81e14), ribbon);
			guiFont->drawustring(CampaignMode::GetLanguage() == "en" ? L"MANDATORY" : L"BẮT BUỘC KÍCH HOẠT", ribbon, irr::video::SColor(0xffffffff), true, true, &ribbon);
		}

		irr::gui::IGUIButton* btns[] = {
			btnActivate, btnSummon, btnSPSummon,
			btnMSet, btnSSet, btnRepos,
			btnAttack, btnShowList, btnOperation,
			btnReset, btnCmdClose
		};
		if(themed) { // one long label must not leave the menu with two fonts
			for(auto* b : btns) {
				if(b && b->isVisible() && static_cast<int>(titleFont->getDimensionustring(b->getText()).Width) > b->getAbsolutePosition().getWidth() - Scale(8))
					actionFont = textFont;
			}
		}
		for(auto* b : btns) {
			if(!b || !b->isVisible())
				continue;
			const int stKind = (b == btnSummon || b == btnSPSummon || b == btnActivate || b == btnAttack || b == btnOperation) ? 1 : (b == btnCmdClose ? 2 : 0);
			drawStyledActionBtn(b, stKind);
		}
	}
}
// Goat Pro Journey: word-wraps text to a pixel width with the given font.
static std::vector<std::wstring> JourneyWrap(irr::gui::CGUITTFont* font, const std::wstring& text, int width) {
	std::vector<std::wstring> lines;
	size_t start = 0;
	while(start <= text.size()) {
		size_t nl = text.find(L'\n', start);
		if(nl == std::wstring::npos)
			nl = text.size();
		const auto paragraph = text.substr(start, nl - start);
		std::wstring current;
		for(size_t pos = 0; pos <= paragraph.size();) {
			size_t end = paragraph.find(L' ', pos);
			if(end == std::wstring::npos)
				end = paragraph.size();
			const auto word = paragraph.substr(pos, end - pos);
			const auto next = current.empty() ? word : current + L" " + word;
			if(!current.empty() && static_cast<int>(font->getDimensionustring(next.c_str()).Width) > width) {
				lines.push_back(current);
				current = word;
			} else
				current = next;
			pos = end + 1;
		}
		lines.push_back(current);
		start = nl + 1;
	}
	return lines;
}
static irr::video::SColor JourneyFade(irr::video::SColor c, float a) {
	c.setAlpha(static_cast<irr::u32>(static_cast<float>(c.getAlpha()) * std::clamp(a, 0.0f, 1.0f)));
	return c;
}
// The card shown when a sigil or modifier fires: tier colours, name bar, owner strip, wrapped effect text. No picture.
void Game::DrawJourneyBig() {
	if(!textFont || !guiFont) {
		showcard = 0;
		return;
	}
	constexpr float total = 45.0f;
	const float t = showcardp;
	float a = 1.0f;
	if(t < 6.0f)
		a = t / 6.0f;
	else if(t > total - 8.0f)
		a = (total - t) / 8.0f;
	if(a > 0.0f) {
		const bool isVi = CampaignMode::GetLanguage() != "en";
		const auto& s = journeyBig;
		static const irr::u32 tiers[4] = { 0xffd2e0f0, 0xff5cb8ff, 0xffd082ff, 0xffffe066 };
		static const irr::u32 bgTops[4] = { 0xf2425a73, 0xf2254f91, 0xf2683b87, 0xf29e741c };
		static const irr::u32 bgBots[4] = { 0xf5141c26, 0xf50c1933, 0xf5241133, 0xf5362405 };
		static const irr::u32 headers[4] = { 0xc40e141c, 0xc40a162e, 0xc41c0c2a, 0xc4261a04 };
		static const irr::u32 effects[4] = { 0xdc0a0e14, 0xdc081022, 0xdc140a1e, 0xdc181004 };
		static const wchar_t* tierNames[4] = { L"C", L"B", L"A", L"S" };
		const int tier = std::clamp(s.tier, 0, 3);
		const int pad = Scale(10);
		const int cardW = Scale(264);
		const int lineH = static_cast<int>(textFont->getDimensionustring(L"Ag").Height) + Scale(1);
		const int nameH = static_cast<int>(guiFont->getDimensionustring(L"Ag").Height) + Scale(12);
		const int stripH = lineH + Scale(6);
		auto lines = JourneyWrap(textFont, s.text, cardW - pad * 4);
		const int maxLines = std::max(3, (ResizeY(560) - nameH - stripH - pad * 4) / lineH);
		if(static_cast<int>(lines.size()) > maxLines)
			lines.resize(maxLines);
		const int effH = std::max(lineH * 3, static_cast<int>(lines.size()) * lineH) + pad * 2;
		const int cardH = nameH + stripH + effH + pad * 4;
		const int cx = ResizeX(663);
		const int cy = ResizeY(318);
		const irr::core::recti card(cx - cardW / 2, cy - cardH / 2, cx + cardW / 2, cy + cardH / 2);
		driver->draw2DRectangle(JourneyFade(0x90000000, a), irr::core::recti(card.UpperLeftCorner.X - 4, card.UpperLeftCorner.Y - 4, card.LowerRightCorner.X + 4, card.LowerRightCorner.Y + 4));
		const bool themed = DuelTheme::Active();
		const auto white = JourneyFade(0xffffffff, a);
		const auto bodyText = JourneyFade(DuelTheme::Get(DuelTheme::MUTED), a);
		DuelFx::DrawRays(cx, cy, cardH / 2, std::min(t / 14.0f, 1.0f) * a);
		if(themed)
			DuelTheme::Draw(DuelTheme::CARD, card, nullptr, white);
		else
			driver->draw2DRectangle(card, JourneyFade(bgTops[tier], a), JourneyFade(bgTops[tier], a), JourneyFade(bgBots[tier], a), JourneyFade(bgBots[tier], a));
		driver->draw2DRectangleOutline(card, JourneyFade(tiers[tier], a));
		driver->draw2DRectangleOutline(irr::core::recti(card.UpperLeftCorner.X + 2, card.UpperLeftCorner.Y + 2, card.LowerRightCorner.X - 2, card.LowerRightCorner.Y - 2), JourneyFade((tiers[tier] & 0xffffff) | 0x99000000, a));
		const irr::core::recti nameRc(card.UpperLeftCorner.X + pad, card.UpperLeftCorner.Y + pad, card.LowerRightCorner.X - pad, card.UpperLeftCorner.Y + pad + nameH);
		if(!themed)
			driver->draw2DRectangle(JourneyFade(headers[tier], a), nameRc);
		driver->draw2DRectangleOutline(nameRc, JourneyFade((tiers[tier] & 0xffffff) | 0x99000000, a));
		DuelTheme::DrawFit({ titleFont, guiFont }, s.name, nameRc, JourneyFade(themed ? TierColor(tier) : irr::video::SColor(0xfffff2cc), a));
		const irr::core::recti stripRc(nameRc.UpperLeftCorner.X, nameRc.LowerRightCorner.Y + pad, nameRc.LowerRightCorner.X, nameRc.LowerRightCorner.Y + pad + stripH);
		if(!themed)
			driver->draw2DRectangle(JourneyFade(0xc4000000, a), stripRc);
		const wchar_t* kind = s.modify ? (isVi ? L"MODIFY" : L"MODIFIER") : (s.mine ? (isVi ? L"ẤN KÝ CỦA BẠN" : L"YOUR SIGIL") : (isVi ? L"ẤN KÝ CỦA ĐỊCH" : L"ENEMY SIGIL"));
		const auto kindCol = DuelTheme::Get(s.mine ? DuelTheme::MINE : DuelTheme::FOE);
		const std::wstring tierText = std::wstring(isVi ? L"BẬC " : L"TIER ") + tierNames[tier];
		const int tierW = static_cast<int>(textFont->getDimensionustring(tierText.c_str()).Width) + Scale(10);
		const irr::core::recti kindRc(stripRc.UpperLeftCorner.X + Scale(6), stripRc.UpperLeftCorner.Y, stripRc.LowerRightCorner.X - tierW - Scale(4), stripRc.LowerRightCorner.Y);
		textFont->drawustring(kind, kindRc, JourneyFade(kindCol, a), false, true, &stripRc);
		const irr::core::recti tierRc(stripRc.LowerRightCorner.X - tierW, stripRc.UpperLeftCorner.Y, stripRc.LowerRightCorner.X - Scale(4), stripRc.LowerRightCorner.Y);
		textFont->drawustring(tierText.c_str(), tierRc, JourneyFade(TierColor(tier), a), true, true, &stripRc);
		const irr::core::recti effRc(stripRc.UpperLeftCorner.X, stripRc.LowerRightCorner.Y + pad, stripRc.LowerRightCorner.X, stripRc.LowerRightCorner.Y + pad + effH);
		if(themed)
			DuelTheme::Draw(DuelTheme::INSET, effRc, nullptr, white);
		else {
			driver->draw2DRectangle(JourneyFade(effects[tier], a), effRc);
			driver->draw2DRectangleOutline(effRc, JourneyFade((tiers[tier] & 0xffffff) | 0x66000000, a));
		}
		int y = effRc.UpperLeftCorner.Y + pad;
		for(const auto& line : lines) {
			const irr::core::recti rc(effRc.UpperLeftCorner.X + pad, y, effRc.LowerRightCorner.X - pad, y + lineH);
			textFont->drawustring(line.c_str(), rc, bodyText, false, true, &effRc);
			y += lineH;
		}
	}
	showcardp += static_cast<float>(delta_time) * 60.0f / 1000.0f;
	if(showcardp >= total)
		showcard = 0;
}
// Later activations of the same sigil in a turn: one fading line each (3 at most), the duel does not stop.
void Game::DrawJourneyToasts() {
	if(journeyToasts.empty() || !textFont)
		return;
	constexpr float life = 1200.0f;
	const int lineH = static_cast<int>(textFont->getDimensionustring(L"Ag").Height) + Scale(8);
	const auto corner = DuelTheme::Active() ? DuelTheme::Layout().toast : irr::core::vector2di(312, 286);
	const int left = ResizeX(corner.X);
	int y = ResizeY(corner.Y);
	for(auto it = journeyToasts.begin(); it != journeyToasts.end();) {
		it->age += static_cast<float>(delta_time);
		if(it->age >= life) {
			it = journeyToasts.erase(it);
			continue;
		}
		float a = 1.0f;
		if(it->age < 150.0f)
			a = it->age / 150.0f;
		else if(it->age > life - 400.0f)
			a = (life - it->age) / 400.0f;
		const int x = left - static_cast<int>((1.0f - DuelFx::OutCubic(it->age / 220.0f)) * Scale(40)); // slides in
		const std::wstring label = (it->mine ? L"+ " : L"- ") + it->name;
		const int w = static_cast<int>(textFont->getDimensionustring(label.c_str()).Width) + Scale(16);
		const irr::core::recti rc(x, y, x + w, y + lineH);
		if(DuelTheme::Active())
			DuelTheme::Draw(DuelTheme::TOAST, rc, nullptr, JourneyFade(0xffffffff, a));
		else
			driver->draw2DRectangle(JourneyFade(0xc0140e08, a), rc);
		driver->draw2DRectangleOutline(rc, JourneyFade(TierColor(std::clamp(it->tier, 0, 3)), a));
		const auto color = DuelTheme::Active() ? DuelTheme::Get(it->mine ? DuelTheme::MINE : DuelTheme::FOE) : irr::video::SColor(it->mine ? 0xffbdf0c4 : 0xffffc2c2);
		textFont->drawustring(label.c_str(), rc, JourneyFade(color, a), true, true, &rc);
		y += lineH + Scale(3);
		++it;
	}
}
void Game::DrawSpec() {
	DrawJourneyToasts();
	const auto drawrect2 = ResizeWin(574, 150, 574 + CARD_IMG_WIDTH, 150 + CARD_IMG_HEIGHT);
	if(showcard == 1 || showcard == 2 || showcard == 5 || showcard == 7) {
		const auto middle = drawrect2.getCenter();
		const float t = showcard == 1 ? showcarddif / 90.0f : showcard == 5 ? showcarddif / 127.0f : showcard == 7 ? showcarddif / 90.0f : 1.0f - showcarddif / CARD_IMG_WIDTH_F;
		DuelFx::DrawRays(middle.X, middle.Y, drawrect2.getHeight() * 11 / 20, std::clamp(t, 0.0f, 1.0f));
	}
	if(showcard) {
		switch(showcard) {
		case 1: {
			auto cardtxt = imageManager.GetTextureCard(showcardcode, imgType::ART);
			auto cardrect = irr::core::rect<irr::s32>(irr::core::vector2di(0, 0), irr::core::dimension2di(cardtxt->getOriginalSize()));
			driver->draw2DImage(cardtxt, drawrect2, cardrect);
			driver->draw2DImage(imageManager.tMask, ResizeWin(574, 150, 574 + (showcarddif > CARD_IMG_WIDTH ? CARD_IMG_WIDTH : showcarddif), 404),
								Scale<irr::s32>(CARD_IMG_HEIGHT - showcarddif, 0, CARD_IMG_HEIGHT - (showcarddif > CARD_IMG_WIDTH ? showcarddif - CARD_IMG_WIDTH : 0), CARD_IMG_HEIGHT), 0, 0, true);
			showcarddif += (900.0f / 1000.0f) * (float)delta_time;
			if(std::round(showcarddif) >= CARD_IMG_HEIGHT) {
				showcard = 2;
				showcarddif = 0;
			}
			break;
		}
		case 2: {
			auto cardtxt = imageManager.GetTextureCard(showcardcode, imgType::ART);
			auto cardrect = irr::core::rect<irr::s32>(irr::core::vector2di(0, 0), irr::core::dimension2di(cardtxt->getOriginalSize()));
			driver->draw2DImage(cardtxt, drawrect2, cardrect);
			driver->draw2DImage(imageManager.tMask, ResizeWin(574 + showcarddif, 150, 751, 404), Scale(0, 0, CARD_IMG_WIDTH - showcarddif, 254), 0, 0, true);
			showcarddif += (900.0f / 1000.0f) * (float)delta_time;
			if(showcarddif >= CARD_IMG_WIDTH) {
				showcard = 0;
			}
			break;
		}
		case 3: {
			auto cardtxt = imageManager.GetTextureCard(showcardcode, imgType::ART);
			auto cardrect = irr::core::rect<irr::s32>(irr::core::vector2di(0, 0), irr::core::dimension2di(cardtxt->getOriginalSize()));
			driver->draw2DImage(cardtxt, drawrect2, cardrect);
			driver->draw2DImage(imageManager.tNegated, ResizeWin(536 + showcarddif, 141 + showcarddif, 793 - showcarddif, 397 - showcarddif), Scale(0, 0, 128, 128), 0, 0, true);
			if(showcarddif < 64)
				showcarddif += (240.0f / 1000.0f) * (float)delta_time;
			break;
		}
		case 4: {
			auto cardtxt = imageManager.GetTextureCard(showcardcode, imgType::ART);
			auto cardrect = irr::core::rect<irr::s32>(irr::core::vector2di(0, 0), irr::core::dimension2di(cardtxt->getOriginalSize()));
			matManager.c2d[0] = ((int)std::round(showcarddif) << 24) | 0xffffff;
			matManager.c2d[1] = ((int)std::round(showcarddif) << 24) | 0xffffff;
			matManager.c2d[2] = ((int)std::round(showcarddif) << 24) | 0xffffff;
			matManager.c2d[3] = ((int)std::round(showcarddif) << 24) | 0xffffff;
			driver->draw2DImage(cardtxt, drawrect2, cardrect, 0, matManager.c2d, true);
			if(showcarddif < 255)
				showcarddif += (1020.0f / 1000.0f) * (float)delta_time;
			break;
		}
		case 5: {
			auto cardtxt = imageManager.GetTextureCard(showcardcode, imgType::ART);
			auto cardrect = irr::core::rect<irr::s32>(irr::core::vector2di(0, 0), irr::core::dimension2di(cardtxt->getOriginalSize()));
			matManager.c2d[0] = ((int)std::round(showcarddif) << 25) | 0xffffff;
			matManager.c2d[1] = ((int)std::round(showcarddif) << 25) | 0xffffff;
			matManager.c2d[2] = ((int)std::round(showcarddif) << 25) | 0xffffff;
			matManager.c2d[3] = ((int)std::round(showcarddif) << 25) | 0xffffff;
			auto rect = ResizeWin(662 - showcarddif * (CARD_IMG_WIDTH_F / CARD_IMG_HEIGHT_F), 277 - showcarddif, 662 + showcarddif * (CARD_IMG_WIDTH_F / CARD_IMG_HEIGHT_F), 277 + showcarddif);
			driver->draw2DImage(cardtxt, rect, cardrect, 0, matManager.c2d, true);
			if(showcarddif < 127.0f) {
				showcarddif += (540.0f / 1000.0f) * (float)delta_time;
				if(showcarddif > 127.0f)
					showcarddif = 127.0f;
			}
			break;
		}
		case 6: {
			auto cardtxt = imageManager.GetTextureCard(showcardcode, imgType::ART);
			auto cardrect = irr::core::rect<irr::s32>(irr::core::vector2di(0, 0), irr::core::dimension2di(cardtxt->getOriginalSize()));
			driver->draw2DImage(cardtxt, drawrect2, cardrect);
			driver->draw2DImage(imageManager.tNumber, ResizeWin(536 + showcarddif, 141 + showcarddif, 793 - showcarddif, 397 - showcarddif),
								Scale(((int)std::round(showcardp) % 5) * 64, ((int)std::round(showcardp) / 5) * 64, ((int)std::round(showcardp) % 5 + 1) * 64, ((int)std::round(showcardp) / 5 + 1) * 64), 0, 0, true);
			if(showcarddif < 64)
				showcarddif += (240.0f / 1000.0f) * (float)delta_time;
			break;
		}
		case 7: {
			auto cardtxt = imageManager.GetTextureCard(showcardcode, imgType::ART);
			auto cardrect = irr::core::rect<irr::s32>(irr::core::vector2di(0, 0), irr::core::dimension2di(cardtxt->getOriginalSize()));
			irr::core::vector2di corner[4];
			float y = sin(showcarddif * irr::core::PI / 180.0f) * CARD_IMG_HEIGHT;
			auto a = ResizeWin(574 - (CARD_IMG_HEIGHT - y) * 0.3f, (150 + CARD_IMG_HEIGHT) - y, 751 + (CARD_IMG_HEIGHT - y) * 0.3f, 150 + CARD_IMG_HEIGHT);
			auto b = ResizeWin(574, 150, 574 + CARD_IMG_WIDTH, 404);
			corner[0] = a.UpperLeftCorner;
			corner[1] = irr::core::vector2di{ a.LowerRightCorner.X, a.UpperLeftCorner.Y };
			corner[2] = irr::core::vector2di{ b.UpperLeftCorner.X, b.LowerRightCorner.Y };
			corner[3] = b.LowerRightCorner;
			irr::gui::Draw2DImageQuad(driver, cardtxt, cardrect, corner);
			showcardp += (float)delta_time * 60.0f / 1000.0f;
			showcarddif += (540.0f / 1000.0f) * (float)delta_time;
			if(showcarddif >= 90)
				showcarddif = 90;
			if(showcardp >= 60) {
				showcardp = 0;
				showcarddif = 0;
			}
			break;
		}
		case 20:
			DrawJourneyBig();
			break;
		case 100: {
			if(showcardp < 60) {
				driver->draw2DImage(imageManager.tHand[(showcardcode >> 16) & 0x3], Resize(615, showcarddif));
				driver->draw2DImage(imageManager.tHand[showcardcode & 0x3], Resize(615, 540 - showcarddif));
				float dy = -0.333333f * showcardp + 10;
				showcardp += (float)delta_time * 60.0f / 1000.0f;
				if(showcardp < 30)
					showcarddif += (dy * 60.f / 1000.0f) * (float)delta_time;
			} else
				showcard = 0;
			break;
		}
		case 101: {
			irr::core::ustring lstr = L"";
			if(1 <= showcardcode && showcardcode <= 14) {
				lstr = gDataManager->GetSysString(1700 + showcardcode);
			}
			// Smooth feathered ribbon centered vertically & horizontally over the duel field
			const int fieldL = ResizeX(302);
			const int fieldR = ResizeX(1024);
			const int fieldW = fieldR - fieldL;
			const int centerY = ResizeY(318);
			const int ribH = std::max(Scale(48), static_cast<int>(lpcFont->getDimensionustring(lstr).Height) + Scale(18));
			const int ribTop = centerY - ribH / 2;
			const int ribBot = centerY + ribH / 2;

			float aNorm = 1.0f;
			int slideX = 0;
			if(showcardp < 10.0f) {
				aNorm = std::clamp(showcardp / 10.0f, 0.0f, 1.0f);
				slideX = static_cast<int>(-(1.0f - DuelFx::OutCubic(aNorm)) * Scale(60));
			} else if(showcardp < showcarddif) {
				aNorm = 1.0f;
				slideX = 0;
			} else if(showcardp < showcarddif + 10.0f) {
				aNorm = std::clamp((showcarddif + 10.0f - showcardp) / 10.0f, 0.0f, 1.0f);
				slideX = static_cast<int>((1.0f - aNorm) * Scale(60));
			} else {
				aNorm = 0.0f;
			}

			if(aNorm > 0.01f && DuelTheme::Active()) {
				namespace T = DuelTheme;
				// the opponent's turn and a loss use their own ribbon
				const bool mine = showcardcode == 1 || (showcardcode != 2 && ((dInfo.turn <= 0) ? dInfo.isFirst : (dInfo.isFirst == ((dInfo.turn % 2) == 1))));
				const bool in = showcardp < 10.0f;
				const float k = in ? DuelFx::OutBack(aNorm) : aNorm;
				const bool finish = showcardcode <= 3; // won, lost, draw: a larger ribbon over a dimmed field
				auto* bigFont = finish && finishFont ? finishFont : lpcFont;
				const int half = std::max(Scale(120), static_cast<int>(bigFont->getDimensionustring(lstr).Width) / 2 + Scale(60));
				if(finish) {
					driver->draw2DRectangle(irr::video::SColor(static_cast<irr::u32>((showcardcode == 1 ? 120 : 165) * aNorm), 0, 0, 0), { fieldL, 0, ResizeX(1024) + Scale(400), ResizeY(640) + Scale(400) });
					if(showcardcode == 1)
						DuelFx::DrawRays((fieldL + fieldR) / 2, centerY, ResizeY(250), aNorm);
				}
				const int cx = (fieldL + fieldR) / 2 + (in ? 0 : static_cast<int>((1.0f - aNorm) * Scale(80)));
				const int hh = std::max(1, static_cast<int>(ribH * (finish ? 0.8f : 0.58f) * k)), hw = std::min((fieldR - fieldL) / 2, static_cast<int>(half * (in ? 0.7f + 0.3f * k : 1.0f)));
				const irr::video::SColor tint(static_cast<irr::u32>(255 * aNorm), 255, 255, 255);
				T::Draw(mine ? T::RIBBON : T::RIBBON_FOE, { cx - hw, centerY - hh, cx + hw, centerY + hh }, nullptr, tint);
				const irr::core::recti text(cx - hw, centerY - ribH, cx + hw, centerY + ribH);
				T::DrawFit({ bigFont, lpcFont, titleFont }, std::wstring(gDataManager->GetSysString(1700 + showcardcode)), text, T::Get(mine ? T::RIBBON_INK : T::RIBBON_FOE_INK, aNorm), T::Get(T::SHADOW, aNorm));
				if(showcardp >= 10.0f && showcardp < showcarddif && dInfo.vic_string.size() && (showcardcode == 1 || showcardcode == 2)) {
					const irr::core::recti reason(fieldL + Scale(60), centerY + hh + Scale(8), fieldR - Scale(60), centerY + hh + Scale(44));
					T::Draw(T::PANEL, reason);
					T::DrawFit({ guiFont, adFont }, dInfo.vic_string, { reason.UpperLeftCorner.X + Scale(10), reason.UpperLeftCorner.Y, reason.LowerRightCorner.X - Scale(10), reason.LowerRightCorner.Y }, T::Get(T::BODY));
				}
			} else if(aNorm > 0.01f) {
				const irr::u32 bgA = static_cast<irr::u32>(aNorm * 215.0f);
				const irr::u32 bdA = static_cast<irr::u32>(aNorm * 235.0f);
				const irr::u32 txtA = static_cast<irr::u32>(aNorm * 255.0f);
				const int fadeW = fieldW / 5;
				const int midL = fieldL + fadeW;
				const int midR = fieldR - fadeW;
				const irr::video::SColor cTrans(0, 14, 10, 7);
				const irr::video::SColor cDark(bgA, 18, 13, 9);
				const irr::video::SColor gTrans(0, 236, 194, 96);
				const irr::video::SColor gLine(bdA, 240, 198, 98);

				// Feathered dark backdrop (left fade -> solid center -> right fade)
				driver->draw2DRectangle(irr::core::recti(fieldL, ribTop, midL, ribBot), cTrans, cDark, cTrans, cDark);
				driver->draw2DRectangle(cDark, irr::core::recti(midL, ribTop, midR, ribBot));
				driver->draw2DRectangle(irr::core::recti(midR, ribTop, fieldR, ribBot), cDark, cTrans, cDark, cTrans);

				// Top & bottom feathered gold trim lines
				driver->draw2DRectangle(irr::core::recti(fieldL, ribTop, midL, ribTop + 2), gTrans, gLine, gTrans, gLine);
				driver->draw2DRectangle(gLine, irr::core::recti(midL, ribTop, midR, ribTop + 2));
				driver->draw2DRectangle(irr::core::recti(midR, ribTop, fieldR, ribTop + 2), gLine, gTrans, gLine, gTrans);

				driver->draw2DRectangle(irr::core::recti(fieldL, ribBot - 2, midL, ribBot), gTrans, gLine, gTrans, gLine);
				driver->draw2DRectangle(gLine, irr::core::recti(midL, ribBot - 2, midR, ribBot));
				driver->draw2DRectangle(irr::core::recti(midR, ribBot - 2, fieldR, ribBot), gLine, gTrans, gLine, gTrans);

				// Centered Phase Text with deep shadow
				const irr::core::recti txtRc(fieldL + slideX, ribTop, fieldR + slideX, ribBot);
				const irr::core::recti shdRc(txtRc.UpperLeftCorner.X + 2, txtRc.UpperLeftCorner.Y + 2, txtRc.LowerRightCorner.X + 2, txtRc.LowerRightCorner.Y + 2);
				lpcFont->drawustring(lstr, shdRc, irr::video::SColor(txtA, 0, 0, 0), true, true, &txtRc);
				lpcFont->drawustring(lstr, txtRc, irr::video::SColor(txtA, 255, 234, 148), true, true, &txtRc);

				if(showcardp >= 10.0f && showcardp < showcarddif && dInfo.vic_string.size() && (showcardcode == 1 || showcardcode == 2)) {
					const irr::core::recti vicRc(fieldL + fadeW, ribBot + Scale(4), fieldR - fadeW, ribBot + Scale(26));
					driver->draw2DRectangle(0xb0000000, vicRc);
					DrawShadowText(guiFont, dInfo.vic_string, vicRc, Resize(-1, -1, 0, 0), 0xffffffff, 0xff000000, true, true);
				}
			}
			showcardp += std::min(((float)delta_time * 60.0f / 1000.0f), showcarddif - showcardp);
			break;
		}
		}
	}
	if(is_attacking && DuelFx::GetLevel() != DuelFx::OFF && dField.attacker) {
		const auto& from = dField.attacker->curPos;
		const float x = 2 * atk_t.X - from.X, y = 2 * atk_t.Y - from.Y;
		DuelFx::MarkStrike(from.X, from.Y, x, y, dField.attacker->controler);
	} else if(is_attacking) {
		irr::core::matrix4 matk;
		matk.setTranslation(atk_t);
		matk.setRotationRadians(atk_r);
		driver->setTransform(irr::video::ETS_WORLD, matk);
		matManager.mATK.AmbientColor = skin::DUELFIELD_ATTACK_ARROW_VAL;
		matManager.mATK.DiffuseColor = (skin::DUELFIELD_ATTACK_ARROW_VAL.getAlpha() << 24) | 0xffffff;
		driver->setMaterial(matManager.mATK);
		driver->drawVertexPrimitiveList(&matManager.vArrow[std::min(static_cast<int>(attack_sv) * 4, 28)], 12, matManager.iArrow, 10, irr::video::EVT_STANDARD, irr::scene::EPT_TRIANGLE_STRIP);
		attack_sv += (60.0f / 1000.0f) * delta_time;
		if (static_cast<int>(attack_sv) > 9)
			attack_sv = 0.0f;
	}
	bool showChat = true;
	if(hideChat) {
		showChat = false;
		hideChatTimer = 10;
	} else if(hideChatTimer > 0) {
		showChat = false;
		hideChatTimer--;
	}
	for(int i = 0; i < 8; ++i) {
		static constexpr uint32_t chatColor[] = {0xffffffff, 0xffffffff, 0xffffffff, 0xffffffff, 0xffffffff, 0xffffffff, 0xffffffff, 0xffffffff, 0xff8080ff, 0xffff4040, 0xffff4040,
										   0xffff4040, 0xff40ff40, 0xff4040ff, 0xff40ffff, 0xffff40ff, 0xffffff40, 0xffffffff, 0xff808080, 0xff404040};
		if(chatTiming[i] > 0.0f) {
			chatTiming[i] -= (float)delta_time * 60.0f / 1000.0f;
			if(dInfo.isStarted && i >= 5)
				continue;
			if(!showChat && i > 2)
				continue;
			int w = textFont->getDimensionustring(chatMsg[i]).Width;
			irr::core::recti chatrect = wChat->getRelativePosition();
			auto rectloc = chatrect;
			rectloc -= irr::core::vector2di(0, (i + 1) * chatrect.getHeight() + Scale(1));
			rectloc.LowerRightCorner.X = rectloc.UpperLeftCorner.X + w + Scale(4);
			auto msgloc = chatrect;
			msgloc -= irr::core::vector2di(Scale(-2), (i + 1) * chatrect.getHeight() + Scale(1));
			auto shadowloc = msgloc + irr::core::vector2di(1, 1);
			driver->draw2DRectangle(rectloc, 0xa0000000, 0xa0000000, 0xa0000000, 0xa0000000);
			textFont->drawustring(chatMsg[i], msgloc, 0xff000000, false, false);
			textFont->drawustring(chatMsg[i], shadowloc, chatColor[chatType[i]], false, false);
		}
	}
}
void Game::DrawBackImage(irr::video::ITexture* texture, bool resized) {
	static irr::video::ITexture* prevbg = nullptr;
	static irr::core::recti dest_size = { 0,0,0,0 };
	static irr::core::recti bg_size = { 0,0,0,0 };
	static bool was_scaled = false;
	if(was_scaled && !gGameConfig->scale_background) {
		was_scaled = false;
		prevbg = nullptr;
	} else if(!was_scaled && gGameConfig->scale_background) {
		was_scaled = true;
		prevbg = nullptr;
	}
	if(resized)
		prevbg = nullptr;
	if(!texture)
		return;
	if((CampaignMode::IsActive() || CampaignMode::IsReplayOnly()) && dInfo.isInDuel) {
		// Left sidebar dark Obsidian base behind Card Info, right field gets aspect-preserving centered Duel Mat
		driver->draw2DRectangle(DuelTheme::Get(DuelTheme::SIDE_BASE), Resize(0, 0, 300, 640));
		if(DuelTheme::Active())
			DuelTheme::Draw(DuelTheme::SIDE, Resize(0, 0, 300, 640));
		driver->draw2DRectangle(DuelTheme::Get(DuelTheme::SIDE_LINE), Resize(300, 0, 302, 640));
		const auto fieldRect = Resize(302, 0, 1024, 640);
		const int tw = static_cast<int>(texture->getOriginalSize().Width);
		const int th = static_cast<int>(texture->getOriginalSize().Height);
		const int fw = std::max(1, fieldRect.getWidth());
		const int fh = std::max(1, fieldRect.getHeight());
		irr::core::recti srcRect(0, 0, tw, th);
		if(tw > 0 && th > 0) {
			const float targetAspect = static_cast<float>(fw) / static_cast<float>(fh);
			const float imgAspect = static_cast<float>(tw) / static_cast<float>(th);
			if(imgAspect > targetAspect) {
				const int cropW = std::max(1, static_cast<int>(th * targetAspect));
				const int xOff = (tw - cropW) / 2;
				srcRect = irr::core::recti(xOff, 0, xOff + cropW, th);
			} else if(imgAspect < targetAspect) {
				const int cropH = std::max(1, static_cast<int>(tw / targetAspect));
				const int yOff = (th - cropH) / 2;
				srcRect = irr::core::recti(0, yOff, tw, yOff + cropH);
			}
		}
		driver->draw2DImage(texture, fieldRect, srcRect, &fieldRect, nullptr, true);
		return;
	}
	if(texture != prevbg) {
		prevbg = texture;
		dest_size = Resize(0, 0, 1024, 640);
		bg_size = irr::core::recti(0, 0, texture->getOriginalSize().Width, texture->getOriginalSize().Height);
		if(!gGameConfig->scale_background) {
			irr::core::rectf dest_sizef(0, 0, dest_size.getWidth(), dest_size.getHeight());
			irr::core::rectf bg_sizef(0, 0, bg_size.getWidth(), bg_size.getHeight());
			float width = ((bg_sizef.getWidth() / bg_sizef.getHeight()) * dest_sizef.getHeight()) - dest_sizef.getWidth();
			float height = ((bg_sizef.getHeight() / bg_sizef.getWidth()) * dest_sizef.getWidth()) - dest_sizef.getHeight();
			if(width > 0) {
				int off = std::ceil(width * 0.5f);
				dest_size = irr::core::recti({ -off, 0, dest_size.getWidth() + off, dest_size.getHeight() });
			} else if(height > 0) {
				int off = std::ceil(height * 0.5f);
				dest_size = irr::core::recti({ 0, -off, dest_size.getWidth(), dest_size.getHeight() + off });
			}
		}
	}
	if(gGameConfig->accurate_bg_resize)
		imageManager.draw2DImageFilterScaled(texture, dest_size, bg_size);
	else
		driver->draw2DImage(texture, dest_size, bg_size);
}
void Game::ShowElement(irr::gui::IGUIElement * win, int autoframe) {
	FadingUnit fu;
	fu.fadingSize = win->getRelativePosition();
	fu.wasEnabled = win->isEnabled();
	win->setEnabled(false);
	for(auto fit = fadingList.begin(); fit != fadingList.end(); ++fit) {
		if(win == fit->guiFading) {
			if(win != wOptions) // the size of wOptions is always set by ClientField::ShowSelectOption before showing it
				fu.fadingSize = fit->fadingSize;
			fu.wasEnabled = fit->wasEnabled;
		}
	}
	irr::core::vector2di center = fu.fadingSize.getCenter();
	fu.fadingFrame = 10.0f * 1000.0f / 60.0f;
	fu.fadingDest.X = fu.fadingSize.getWidth() / fu.fadingFrame;
	fu.fadingDest.Y = (fu.fadingSize.getHeight() - 4) / fu.fadingFrame;
	fu.fadingUL = center;
	fu.fadingLR = center;
	fu.fadingUL.Y -= 2;
	fu.fadingLR.Y += 2;
	fu.guiFading = win;
	fu.isFadein = true;
	fu.autoFadeoutFrame = autoframe * 1000 / 60;
	fu.signalAction = 0;
	if(win == wPosSelect) {
		btnPSAU->setDrawImage(false);
		btnPSAD->setDrawImage(false);
		btnPSDU->setDrawImage(false);
		btnPSDD->setDrawImage(false);
	}
	if(win == wCardSelect) {
		for(int i = 0; i < 5; ++i)
			btnCardSelect[i]->setDrawImage(false);
	}
	if(win == wCardDisplay) {
		for(int i = 0; i < 5; ++i)
			btnCardDisplay[i]->setDrawImage(false);
	}
	win->setRelativePosition(Scale(center.X, center.Y, 0, 0));
	fadingList.push_back(fu);
}
void Game::HideElement(irr::gui::IGUIElement * win, bool set_action) {
	FadingUnit fu;
	fu.fadingSize = win->getRelativePosition();
	fu.wasEnabled = win->isEnabled();
	win->setEnabled(false);
	for(auto fit = fadingList.begin(); fit != fadingList.end(); ++fit) {
		if(win == fit->guiFading) {
			fu.fadingSize = fit->fadingSize;
			fu.wasEnabled = fit->wasEnabled;
		}
	}
	fu.fadingFrame = 10.0f * 1000.0f / 60.0f;
	fu.fadingDest.X = fu.fadingSize.getWidth() / fu.fadingFrame;
	fu.fadingDest.Y = (fu.fadingSize.getHeight() - 4) / fu.fadingFrame;
	fu.fadingUL = fu.fadingSize.UpperLeftCorner;
	fu.fadingLR = fu.fadingSize.LowerRightCorner;
	fu.guiFading = win;
	fu.isFadein = false;
	fu.autoFadeoutFrame = 0;
	fu.signalAction = set_action;
	if(win == wPosSelect) {
		btnPSAU->setDrawImage(false);
		btnPSAD->setDrawImage(false);
		btnPSDU->setDrawImage(false);
		btnPSDD->setDrawImage(false);
	}
	if(win == wCardSelect) {
		for(int i = 0; i < 5; ++i)
			btnCardSelect[i]->setDrawImage(false);
		dField.conti_selecting = false;
	}
	if(win == wCardDisplay) {
		for(int i = 0; i < 5; ++i)
			btnCardDisplay[i]->setDrawImage(false);
	}
	fadingList.push_back(fu);
}
void Game::PopupElement(irr::gui::IGUIElement * element, int hideframe) {
	element->getParent()->bringToFront(element);
	if(!is_building)
		dField.panel = element;
	const auto prevfocused = env->getFocus();
	env->setFocus(element);
	if(prevfocused && (prevfocused->getType() == irr::gui::EGUIET_EDIT_BOX))
		env->setFocus(prevfocused);
	if(!hideframe)
		ShowElement(element);
	else ShowElement(element, hideframe);
}
void Game::WaitFrameSignal(int frame, std::unique_lock<epro::mutex>& _lck) {
	signalFrame = (gGameConfig->quick_animation && frame >= 12) ? 12 * 1000 / 60 : frame * 1000 / 60;
	frameSignal.Wait(_lck);
}
void Game::DrawThumb(const CardDataC* cp, irr::core::vector2di pos, LFList* lflist, bool drag, const irr::core::recti* cliprect, bool load_image) {
	auto code = cp->code;
	auto flit = lflist->GetLimitationIterator(cp);
	int count = 3;
	if(flit == lflist->content.end()) {
		if(lflist->whitelist)
			count = -1;
	} else
		count = flit->second;
	irr::video::ITexture* img = load_image ? imageManager.GetTextureCard(code, imgType::THUMB) : imageManager.tUnknown;
	if (!img)
		return;
	irr::core::dimension2du size = img->getOriginalSize();
	irr::core::recti dragloc = Resize(pos.X, pos.Y, pos.X + CARD_THUMB_WIDTH, pos.Y + CARD_THUMB_HEIGHT);
	irr::core::recti limitloc = Resize(pos.X, pos.Y, pos.X + 20, pos.Y + 20);
	irr::core::recti otloc = Resize(pos.X + 7, pos.Y + 50, pos.X + 37, pos.Y + 65);
	if(drag) {
		dragloc = irr::core::recti(pos.X, pos.Y, pos.X + Scale(CARD_THUMB_WIDTH * window_scale.X), pos.Y + Scale(CARD_THUMB_HEIGHT * window_scale.Y));
		limitloc = irr::core::recti(pos.X, pos.Y, pos.X + Scale(20 * window_scale.X), pos.Y + Scale(20 * window_scale.Y));
		otloc = irr::core::recti(pos.X + 7, pos.Y + 50 * window_scale.Y, pos.X + 37 * window_scale.X, pos.Y + 65 * window_scale.Y);
	}
	driver->draw2DImage(img, dragloc, irr::core::recti(0, 0, size.Width, size.Height), cliprect);
	if(!is_siding) {
		switch(count) {
			case -1:
			case 0:
				imageManager.draw2DImageFilterScaled(imageManager.tLim, limitloc, irr::core::recti(0, 0, 64, 64), cliprect, 0, true);
				break;
			case 1:
				imageManager.draw2DImageFilterScaled(imageManager.tLim, limitloc, irr::core::recti(64, 0, 128, 64), cliprect, 0, true);
				break;
			case 2:
				imageManager.draw2DImageFilterScaled(imageManager.tLim, limitloc, irr::core::recti(0, 64, 64, 128), cliprect, 0, true);
				break;
			default:
				if(cp->ot & SCOPE_LEGEND) {
					imageManager.draw2DImageFilterScaled(imageManager.tLim, limitloc, irr::core::recti(64, 64, 128, 128), cliprect, 0, true);
				}
				break;
		}
#define IDX(scope,idx) case SCOPE_##scope:\
							index = idx;\
							goto draw;
		if(gGameConfig->showScopeLabel && !lflist->whitelist) {
			// Label display logic:
			// If it contains exactly one bit between Anime, Illegal, Video Game, Custom, and Prerelease, display that.
			// Else, if it contains exactly one bit between OCG and TCG, display that.
			switch(cp->ot & ~(SCOPE_PRERELEASE | SCOPE_LEGEND)) {
				int index;
				IDX(OCG,0)
				IDX(TCG,1)
				IDX(ILLEGAL,2)
				IDX(ANIME,3)
				IDX(VIDEO_GAME,5)
				IDX(CUSTOM,6)
				IDX(SPEED,8)
				IDX(RUSH,9)
				default: break;
				draw:
				imageManager.draw2DImageFilterScaled(imageManager.tOT, otloc, irr::core::recti(0, index * 64, 128, index * 64 + 64), cliprect, 0, true);
			}
		}
#undef IDX
	}
}
#define SKCOLOR(what) skin::DECK_WINDOW_##what##_VAL
#define DECKCOLOR(what) SKCOLOR(what##_TOP_LEFT), SKCOLOR(what##_TOP_RIGHT), SKCOLOR(what##_BOTTOM_LEFT), SKCOLOR(what##_BOTTOM_RIGHT)
#define DRAWRECT(what,...) do { driver->draw2DRectangle(Resize(__VA_ARGS__), DECKCOLOR(what)); } while(0)
#define DRAWOUTLINE(what,...) do { driver->draw2DRectangleOutline(Resize(__VA_ARGS__), SKCOLOR(what##_OUTLINE)); } while(0)
void Game::DrawDeckBd() {
	const auto GetDeckSizeStr = [&](const Deck::Vector& deck, const Deck::Vector& pre_deck)->std::wstring {
		if(is_siding)
			return epro::format(L"{} ({})", deck.size(), pre_deck.size());
		return epro::to_wstring(deck.size());
	};
	const auto& current_deck = deckBuilder.GetCurrentDeck();

	//main deck
	{
		DRAWRECT(MAIN_INFO, 310, 137, 797, 157);
		DRAWOUTLINE(MAIN_INFO, 309, 136, 797, 157);

		DrawShadowText(textFont, gDataManager->GetSysString(1330), Resize(314, 136, 409, 156), Resize(1, 1, 1, 1), 0xffffffff, 0xff000000, false, true);

		const auto main_deck_size_str = GetDeckSizeStr(current_deck.main, gdeckManager->pre_deck.main);
		DrawShadowText(numFont, main_deck_size_str, Resize(379, 137, 439, 157), Resize(1, 1, 1, 1), 0xffffffff, 0xff000000, false, true);

		const auto main_types_count_str = epro::format(L"{} {} {} {} {} {}",
													  gDataManager->GetSysString(1312), deckBuilder.main_monster_count,
													  gDataManager->GetSysString(1313), deckBuilder.main_spell_count,
													  gDataManager->GetSysString(1314), deckBuilder.main_trap_count);

		const auto mainpos = Resize(310, 137, 797, 157);
		const auto mainDeckTypeSize = textFont->getDimensionustring(main_types_count_str);
		const auto pos = irr::core::recti(mainpos.LowerRightCorner.X - mainDeckTypeSize.Width - 5, mainpos.UpperLeftCorner.Y,
										  mainpos.LowerRightCorner.X, mainpos.LowerRightCorner.Y);

		DrawShadowText(textFont, main_types_count_str, pos, irr::core::recti{ 1, 1, 1, 1 }, 0xffffffff, 0xff000000, false, true);

		DRAWRECT(MAIN, 310, 160, 797, 436);
		DRAWOUTLINE(MAIN, 309, 159, 797, 436);

		const int cards_per_row = (current_deck.main.size() > 40) ? static_cast<int>((current_deck.main.size() - 41) / 4 + 11) : 10;
		const float dx = 436.0f / (cards_per_row - 1);

		for(int i = 0; i < static_cast<int>(current_deck.main.size()); ++i) {
			DrawThumb(current_deck.main[i], irr::core::vector2di(314 + (i % cards_per_row) * dx, 164 + (i / cards_per_row) * 68), deckBuilder.filterList);
			if(deckBuilder.hovered_pos == 1 && deckBuilder.hovered_seq == i)
				driver->draw2DRectangleOutline(Resize(313 + (i % cards_per_row) * dx, 163 + (i / cards_per_row) * 68, 359 + (i % cards_per_row) * dx, 228 + (i / cards_per_row) * 68), skin::DECK_WINDOW_HOVERED_CARD_OUTLINE_VAL);
		}
	}
	//extra deck
	{
		DRAWRECT(EXTRA_INFO, 310, 440, 797, 460);
		DRAWOUTLINE(EXTRA_INFO, 309, 439, 797, 460);

		DrawShadowText(textFont, gDataManager->GetSysString(1331), Resize(314, 439, 409, 459), Resize(1, 1, 1, 1), 0xffffffff, 0xff000000, false, true);

		const auto extra_deck_size_str = GetDeckSizeStr(current_deck.extra, gdeckManager->pre_deck.extra);
		DrawShadowText(numFont, extra_deck_size_str, Resize(379, 440, 439, 460), Resize(1, 1, 1, 1), 0xffffffff, 0xff000000, false, true);

		const auto extra_types_count_str = epro::format(L"{} {} {} {} {} {} {} {} {} {}",
													   gDataManager->GetSysString(1056), deckBuilder.extra_fusion_count,
													   gDataManager->GetSysString(1073), deckBuilder.extra_xyz_count,
													   gDataManager->GetSysString(1063), deckBuilder.extra_synchro_count,
													   gDataManager->GetSysString(1076), deckBuilder.extra_link_count,
													   gDataManager->GetSysString(1057), deckBuilder.extra_rush_ritual_count);

		const auto extrapos = Resize(310, 440, 797, 460);
		const auto extraDeckTypeSize = textFont->getDimensionustring(extra_types_count_str);
		const auto pos = irr::core::recti(extrapos.LowerRightCorner.X - extraDeckTypeSize.Width - 5, extrapos.UpperLeftCorner.Y,
										  extrapos.LowerRightCorner.X, extrapos.LowerRightCorner.Y);

		DrawShadowText(textFont, extra_types_count_str, pos, irr::core::recti{ 1, 1, 1, 1 }, 0xffffffff, 0xff000000, false, true);

		DRAWRECT(EXTRA, 310, 463, 797, 533);
		DRAWOUTLINE(EXTRA, 309, 462, 797, 533);

		const float dx = (current_deck.extra.size() <= 10) ? (436.0f / 9.0f) : (436.0f / (current_deck.extra.size() - 1));

		for(size_t i = 0; i < current_deck.extra.size(); ++i) {
			DrawThumb(current_deck.extra[i], irr::core::vector2di(314 + i * dx, 466), deckBuilder.filterList);
			if(deckBuilder.hovered_pos == 2 && deckBuilder.hovered_seq == (int)i)
				driver->draw2DRectangleOutline(Resize(313 + i * dx, 465, 359 + i * dx, 531), skin::DECK_WINDOW_HOVERED_CARD_OUTLINE_VAL);
		}
	}
	//side deck
	{
		DRAWRECT(SIDE_INFO, 310, 537, 797, 557);
		DRAWOUTLINE(SIDE_INFO, 309, 536, 797, 557);

		DrawShadowText(textFont, gDataManager->GetSysString(1332), Resize(314, 536, 409, 556), Resize(1, 1, 1, 1), 0xffffffff, 0xff000000, false, true);

		const auto side_deck_size_str = GetDeckSizeStr(current_deck.side, gdeckManager->pre_deck.side);
		DrawShadowText(numFont, side_deck_size_str, Resize(379, 536, 439, 556), Resize(1, 1, 1, 1), 0xffffffff, 0xff000000, false, true);

		const auto side_types_count_str = epro::format(L"{} {} {} {} {} {}",
													  gDataManager->GetSysString(1312), deckBuilder.side_monster_count,
													  gDataManager->GetSysString(1313), deckBuilder.side_spell_count,
													  gDataManager->GetSysString(1314), deckBuilder.side_trap_count);

		const auto sidepos = Resize(310, 537, 797, 557);
		const auto sideDeckTypeSize = textFont->getDimensionustring(side_types_count_str);
		const auto pos = irr::core::recti(sidepos.LowerRightCorner.X - sideDeckTypeSize.Width - 5, sidepos.UpperLeftCorner.Y,
										  sidepos.LowerRightCorner.X, sidepos.LowerRightCorner.Y);

		DrawShadowText(textFont, side_types_count_str, pos, irr::core::recti{ 1, 1, 1, 1 }, 0xffffffff, 0xff000000, false, true);
		DRAWRECT(SIDE, 310, 560, 797, 630);
		DRAWOUTLINE(SIDE, 309, 559, 797, 630);

		const float dx = (current_deck.side.size() <= 10) ? (436.0f / 9.0f) : (436.0f / (current_deck.side.size() - 1));

		for(size_t i = 0; i < current_deck.side.size(); ++i) {
			DrawThumb(current_deck.side[i], irr::core::vector2di(314 + i * dx, 564), deckBuilder.filterList);
			if(deckBuilder.hovered_pos == 3 && deckBuilder.hovered_seq == (int)i)
				driver->draw2DRectangleOutline(Resize(313 + i * dx, 563, 359 + i * dx, 629), skin::DECK_WINDOW_HOVERED_CARD_OUTLINE_VAL);
		}
	}
	//search result
	{
		DRAWRECT(SEARCH_RESULT_INFO, 805, 137, 915, 157);
		DRAWOUTLINE(SEARCH_RESULT_INFO, 804, 136, 915, 157);

		DrawShadowText(textFont, gDataManager->GetSysString(1333), Resize(809, 136, 914, 156), Resize(1, 1, 1, 1), 0xffffffff, 0xff000000, false, true);

		const auto tmpstring = gDataManager->GetSysString(1333);
		const auto size = textFont->getDimensionustring(tmpstring).Width + ResizeX(5);
		const auto pos = irr::core::recti(ResizeX(809) + size, ResizeY(136), ResizeX(809) + size + 10, ResizeY(156));
		DrawShadowText(numFont, deckBuilder.result_string, pos, Resize(0, 1, 0, 1), 0xffffffff, 0xff000000, false, true);

		DRAWRECT(SEARCH_RESULT, 805, 160, 1020, 630);
		DRAWOUTLINE(SEARCH_RESULT, 804, 159, 1020, 630);

		const int prev_pos = deckBuilder.scroll_pos;
		deckBuilder.scroll_pos = floor(scrFilter->getPos() / DECK_SEARCH_SCROLL_STEP);

		const bool draw_thumb = std::abs(prev_pos - deckBuilder.scroll_pos) < (10.0f * 60.0f / 1000.0f) * delta_time;
		const int card_position = deckBuilder.scroll_pos;
		const int height_offset = (scrFilter->getPos() % DECK_SEARCH_SCROLL_STEP) * -1.f * 0.65f;
		const irr::core::recti rect = Resize(805, 160, 1020, 630);

		//loads the thumb of one card before and one after to make the scroll smoother
		int i = (card_position > 0) ? -1 : 0;
		for(; i < 9 && (i + card_position) < (int)deckBuilder.results.size(); ++i) {
			auto ptr = deckBuilder.results[i + card_position];
			if(deckBuilder.hovered_pos == 4 && deckBuilder.hovered_seq == i)
				driver->draw2DRectangle(skin::DECK_WINDOW_HOVERED_CARD_RESULT_VAL, Resize(806, height_offset + 164 + i * 66, 1019, height_offset + 230 + i * 66), &rect);
			DrawThumb(ptr, irr::core::vector2di(810, height_offset + 165 + i * 66), deckBuilder.filterList, false, &rect, draw_thumb);
			if(ptr->type & TYPE_MONSTER) {
				DrawShadowTextPos(textFont, gDataManager->GetName(ptr->code), Resize(859, height_offset + 164 + i * 66, 955, height_offset + 185 + i * 66),
								  Resize(860, height_offset + 165 + i * 66, 955, height_offset + 185 + i * 66), 0xffffffff, 0xff000000, false, false, &rect);
				if(ptr->type & TYPE_LINK) {
					DrawShadowTextPos(textFont, epro::format(L"{}/{}", gDataManager->FormatAttribute(ptr->attribute), gDataManager->FormatRace(ptr->race)),
									  Resize(859, height_offset + 186 + i * 66, 955, height_offset + 207 + i * 66),
									  Resize(860, height_offset + 187 + i * 66, 955, height_offset + 207 + i * 66), 0xffffffff, 0xff000000, false, false, &rect);
				} else {
					const wchar_t* form = L"\u2605";
					if(ptr->type & TYPE_XYZ) form = L"\u2606";
					DrawShadowTextPos(textFont, epro::format(L"{}/{} {}{}", gDataManager->FormatAttribute(ptr->attribute), gDataManager->FormatRace(ptr->race), form, ptr->level),
									  Resize(859, height_offset + 186 + i * 66, 955, height_offset + 207 + i * 66),
									  Resize(860, height_offset + 187 + i * 66, 955, height_offset + 207 + i * 66), 0xffffffff, 0xff000000, false, false, &rect);
				}
			} else {
				DrawShadowTextPos(textFont, gDataManager->GetName(ptr->code), Resize(859, height_offset + 164 + i * 66, 955, height_offset + 185 + i * 66),
								  Resize(860, height_offset + 165 + i * 66, 955, height_offset + 185 + i * 66), 0xffffffff, 0xff000000, false, false, &rect);
				DrawShadowTextPos(textFont, gDataManager->FormatType(ptr->type), Resize(859, height_offset + 186 + i * 66, 955, height_offset + 207 + i * 66),
								  Resize(860, height_offset + 187 + i * 66, 955, height_offset + 207 + i * 66), 0xffffffff, 0xff000000, false, false, &rect);
			}
			auto GetScopeString = [&ptr]()->std::wstring {
				auto scope = gDataManager->FormatScope(ptr->ot, true);
				if(ptr->type & TYPE_MONSTER) {
					std::wstring buffer;
					if(ptr->type & TYPE_LINK) {
						if(ptr->attack < 0)
							buffer = epro::format(L"?/Link {}\t", ptr->level);
						else
							buffer = epro::format(L"{}/Link {}\t", ptr->attack, ptr->level);
					} else {
						if(ptr->attack < 0 && ptr->defense < 0)
							buffer = L"?/?";
						else if(ptr->attack < 0)
							buffer = epro::format(L"?/{}", ptr->defense);
						else if(ptr->defense < 0)
							buffer = epro::format(L"{}/?", ptr->attack);
						else
							buffer = epro::format(L"{}/{}", ptr->attack, ptr->defense);
					}
					if(ptr->type & TYPE_PENDULUM)
						buffer.append(epro::format(L" {}/{}", ptr->lscale, ptr->rscale));
					if(!scope.empty())
						return epro::format(L"{} [{}]", buffer, scope);
					return buffer;
				}
				if(!scope.empty())
					return epro::format(L"[{}]", scope);
				return L"";
			};
			DrawShadowTextPos(textFont, GetScopeString(), Resize(859, height_offset + 208 + i * 66, 955, height_offset + 229 + i * 66),
							  Resize(860, height_offset + 209 + i * 66, 955, height_offset + 229 + i * 66), 0xffffffff, 0xff000000, false, false, &rect);
		}
	}
	if(deckBuilder.is_draging)
		DrawThumb(deckBuilder.dragging_pointer, irr::core::vector2di(deckBuilder.dragx - Scale(CARD_THUMB_WIDTH / 2), deckBuilder.dragy - Scale(CARD_THUMB_HEIGHT / 2)), deckBuilder.filterList, true);
}
#undef DRAWRECT
#undef DECKCOLOR
#undef SKCOLOR
}
