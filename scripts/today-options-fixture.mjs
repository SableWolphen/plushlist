// User-facing routes for the intentionally nested tools.
export async function todayOptions(page) {
  const sheet=page.getByRole('dialog',{name:'Today options',exact:true});
  if(!await sheet.isVisible()) await page.getByRole('region',{name:"Today's checklist"}).getByRole('button',{name:'Options',exact:true}).click();
  await sheet.waitFor();
  return sheet;
}
export async function expandToday(page,open=true) {
  const region=page.getByRole('region',{name:"Today's checklist"});
  await region.waitFor();
  const reveal=region.getByRole("button",{name:"Show today’s list",exact:true});
  if(open&&await reveal.isVisible())await reveal.click();
  const blocks=region.locator(".pl-today-blocks");
  if(await blocks.isVisible()) {
    const returnToStep=blocks.getByRole("button",{name:"Back to single step",exact:true});
    if(!open&&await returnToStep.isVisible()){await returnToStep.click();return true;}
    const toggle=blocks.getByRole("button",{name:open?/^Show \d+ more$/:"Show fewer",exact:true});
    if(await toggle.isVisible())await toggle.click();
    return true;
  }
  const disclosure=region.locator('.pl-today-steps');
  const separate=region.getByRole('button',{name:open?/Show all \d+ tasks here/:'Show fewer tasks'});
  if(!await disclosure.isVisible()&&!await separate.isVisible()){
    await disclosure.or(separate).first().waitFor({timeout:5000}).catch(()=>{});
  }
  if(await disclosure.isVisible()){
    if(await disclosure.evaluate(node=>node.open)!==open)await disclosure.locator(':scope > summary').click();
    return true;
  }
  // Allow the compact tour to compare against older built PNG baselines.
  if(await separate.isVisible()){await separate.click();return true;}
  return false;
}
export async function editToday(page,title){
  const sheet=await todayOptions(page);
  await sheet.getByText('Task or habit options',{exact:true}).click();
  await sheet.getByRole('combobox',{name:'Choose a step'}).selectOption({label:title});
  await sheet.getByRole('button',{name:'Edit '+title,exact:true}).press('Enter');
}
