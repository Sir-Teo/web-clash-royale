import { expect, test } from "@playwright/test";
import { waitForOpening } from "./battle-ready";

for (const [card,clip] of Object.entries({
  earthquake:"spell_poison_radius_blue",
  "royal-delivery":"royale_delivery_blue",
  "goblin-curse":"goblin_curse_ground",
  vines:"spell_vine_deploy_aoe_01",
  void:"sauron_eye_ground",
  "giant-snowball":"snowball_projectile",
})) {
  test(`${card} plays its package effect in battle`,async({page},info)=>{
    await page.addInitScript((id)=>{
      localStorage.setItem("browser-royale.profile.v1",JSON.stringify({
        version:1, seenTutorial:true, sound:false, music:false,
        deck:[id,"archers","giant","musketeer","mini-pekka","fireball","arrows","goblins"],
      }));
    },card);
    await page.goto("/");
    await page.evaluate(()=>{ Math.random=()=>0; });
    await page.locator("#battle-button").click();
    await waitForOpening(page);
    await page.locator(`#hand [data-native-card="${card}"]`).click();
    const point=await page.evaluate((id)=>id==="vines" ? (window as any).__arena.project(3.5,6.5) :
      (window as any).__arena.project(6,id==="royal-delivery"?20:12),card);
    await page.mouse.click(point.x,point.y);
    const visible=()=>page.evaluate((clip)=>{
      const state=(window as any).__arena.state;
      return state.extraSpellAreas.some((s:any)=>s.clip===clip && s.visible && s.frame>=(clip.includes("poison") ? 38 : 16)) ||
        state.projectileArtwork.some((p:any)=>p.visible && p.sprites.some((s:any)=>s.name===clip));
    },clip);
    await expect.poll(visible,{intervals:[50]}).toBe(true);
    if (card==="vines") {
      const phase=()=>page.evaluate(()=>(window as any).__arena.state.vineWraps
        .find((w:any)=>w.size==="XL" && w.clips.length===2)?.phase);
      await expect.poll(phase,{intervals:[50]}).toBe("start");
      await expect.poll(phase,{intervals:[50]}).toBe("loop");
      expect(await visible()).toBe(false);
      await page.screenshot({path:info.outputPath("vines-wrapped.png")});
      await expect.poll(phase,{intervals:[50]}).toBe("end");
      await expect.poll(phase).toBeUndefined();
    } else await page.screenshot({path:info.outputPath(card+".png")});
    await expect.poll(visible,{timeout:12000}).toBe(false);
  });
}
